# Surveillance de l'environnement de démonstration : mêmes alertes que monitoring.tf (Azure).
# Les journaux d'accès de Caddy (JSON) partent dans CloudWatch Logs ; chaque code HTTP surveillé
# devient une métrique, et une alarme prévient l'équipe par e-mail (SNS).

variable "alert_email" {
  description = "Adresse qui reçoit les alertes (passée à l'apply, jamais commitée). Vide : pas d'abonnement."
  type        = string
  default     = ""
}

# ── Clés KMS gérées par l'équipe (rotation annuelle automatique) ─────────────
# Chiffrent les journaux et les topics SNS. La politique autorise CloudWatch à publier
# dans les topics chiffrés et CloudWatch Logs à chiffrer les deux groupes de journaux.

data "aws_caller_identity" "current" {}

locals {
  account_id = data.aws_caller_identity.current.account_id
  kms_policy = {
    for region in [var.region, "us-east-1"] : region => jsonencode({
      Version = "2012-10-17"
      Statement = [
        {
          Sid       = "AccountAdministration"
          Effect    = "Allow"
          Principal = { AWS = "arn:aws:iam::${local.account_id}:root" }
          Action    = "kms:*"
          Resource  = "*"
        },
        {
          Sid       = "CloudWatchAlarmsPublishToEncryptedTopics"
          Effect    = "Allow"
          Principal = { Service = "cloudwatch.amazonaws.com" }
          Action    = ["kms:Decrypt", "kms:GenerateDataKey*"]
          Resource  = "*"
          Condition = { StringEquals = { "aws:SourceAccount" = local.account_id } }
        },
        {
          Sid       = "CloudWatchLogsEncryptDemoLogGroups"
          Effect    = "Allow"
          Principal = { Service = "logs.${region}.amazonaws.com" }
          Action    = ["kms:Encrypt*", "kms:Decrypt*", "kms:ReEncrypt*", "kms:GenerateDataKey*", "kms:Describe*"]
          Resource  = "*"
          Condition = {
            ArnLike = { "kms:EncryptionContext:aws:logs:arn" = "arn:aws:logs:${region}:${local.account_id}:log-group:/clinic-demo/*" }
          }
        },
      ]
    })
  }
}

resource "aws_kms_key" "monitoring" {
  description             = "clinic-demo : journaux et alertes (${var.region})"
  enable_key_rotation     = true
  deletion_window_in_days = 7
  policy                  = local.kms_policy[var.region]
}

resource "aws_kms_alias" "monitoring" {
  name          = "alias/clinic-demo-monitoring"
  target_key_id = aws_kms_key.monitoring.key_id
}

resource "aws_kms_key" "monitoring_us_east_1" {
  provider                = aws.us_east_1
  description             = "clinic-demo : alerte de disponibilite (us-east-1)"
  enable_key_rotation     = true
  deletion_window_in_days = 7
  policy                  = local.kms_policy["us-east-1"]
}

resource "aws_kms_alias" "monitoring_us_east_1" {
  provider      = aws.us_east_1
  name          = "alias/clinic-demo-monitoring"
  target_key_id = aws_kms_key.monitoring_us_east_1.key_id
}

# ── Journaux ─────────────────────────────────────────────────────────────────

resource "aws_cloudwatch_log_group" "app" {
  for_each = toset(["caddy", "api"])
  #checkov:skip=CKV_AWS_338:Rétention de 30 jours : l'environnement est détruit après la soutenance
  name              = "/clinic-demo/${each.key}"
  retention_in_days = 30
  kms_key_id        = aws_kms_key.monitoring.arn
}

# Le démon Docker du serveur écrit dans ces deux groupes, et nulle part ailleurs.
resource "aws_iam_role_policy" "logs" {
  name = "clinic-demo-logs"
  role = aws_iam_role.instance.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource = [for g in aws_cloudwatch_log_group.app : "${g.arn}:*"]
    }]
  })
}

# ── Notifications ────────────────────────────────────────────────────────────

resource "aws_sns_topic" "alerts" {
  name              = "clinic-demo-alerts"
  kms_master_key_id = aws_kms_key.monitoring.arn
}

resource "aws_sns_topic_subscription" "email" {
  count     = var.alert_email == "" ? 0 : 1
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# ── Codes HTTP → métriques → alarmes (seuils identiques à Azure) ────────────

locals {
  http_alerts = {
    "401" = { pattern = "{ $.status = 401 }", threshold = 10, op = "GreaterThanThreshold", why = "Pic de 401 : force brute sur le login ou jetons rejoues (T3, T11)" }
    "403" = { pattern = "{ $.status = 403 }", threshold = 10, op = "GreaterThanThreshold", why = "Pic de 403 : tentatives d acces hors role (T5)" }
    "429" = { pattern = "{ $.status = 429 }", threshold = 1, op = "GreaterThanOrEqualToThreshold", why = "Reponses 429 : un client depasse les quotas (T6)" }
    "5xx" = { pattern = "{ $.status >= 500 }", threshold = 3, op = "GreaterThanThreshold", why = "Erreurs 5xx : panne ou entree qui fait planter l API" }
  }
}

resource "aws_cloudwatch_log_metric_filter" "http" {
  for_each       = local.http_alerts
  name           = "clinic-demo-http-${each.key}"
  log_group_name = aws_cloudwatch_log_group.app["caddy"].name
  pattern        = each.value.pattern

  metric_transformation {
    name          = "Http${each.key}"
    namespace     = "ClinicDemo"
    value         = "1"
    default_value = "0"
  }
}

resource "aws_cloudwatch_metric_alarm" "http" {
  for_each            = local.http_alerts
  alarm_name          = "clinic-demo-http-${each.key}"
  alarm_description   = each.value.why
  namespace           = "ClinicDemo"
  metric_name         = aws_cloudwatch_log_metric_filter.http[each.key].metric_transformation[0].name
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = each.value.threshold
  comparison_operator = each.value.op
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

# ── Serveur : panne matérielle ou système → récupération automatique ─────────

resource "aws_cloudwatch_metric_alarm" "instance_down" {
  alarm_name          = "clinic-demo-instance-status"
  alarm_description   = "Controle d etat EC2 en echec : redemarrage sur un autre hote"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_System"
  dimensions          = { InstanceId = aws_instance.demo.id }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 2
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  alarm_actions       = ["arn:aws:automate:${var.region}:ec2:recover", aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "cpu" {
  alarm_name          = "clinic-demo-cpu"
  alarm_description   = "CPU au-dessus de 80 % pendant 10 minutes"
  namespace           = "AWS/EC2"
  metric_name         = "CPUUtilization"
  dimensions          = { InstanceId = aws_instance.demo.id }
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 2
  threshold           = 80
  comparison_operator = "GreaterThanThreshold"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

# ── Disponibilité vue de l'extérieur : sonde HTTPS sur /health ──────────────
# Les métriques des sondes Route 53 n'existent qu'en us-east-1 : l'alarme et son topic y sont créés.

provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
  default_tags {
    tags = {
      Project     = "clinic-booking"
      Environment = "demo"
      ManagedBy   = "terraform"
    }
  }
}

resource "aws_route53_health_check" "site" {
  fqdn              = local.site_host
  port              = 443
  type              = "HTTPS"
  resource_path     = "/health"
  failure_threshold = 3
  request_interval  = 30
  tags              = { Name = "clinic-demo-health" }
}

resource "aws_sns_topic" "alerts_us_east_1" {
  provider          = aws.us_east_1
  name              = "clinic-demo-alerts"
  kms_master_key_id = aws_kms_key.monitoring_us_east_1.arn
}

resource "aws_sns_topic_subscription" "email_us_east_1" {
  provider  = aws.us_east_1
  count     = var.alert_email == "" ? 0 : 1
  topic_arn = aws_sns_topic.alerts_us_east_1.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

resource "aws_cloudwatch_metric_alarm" "site_down" {
  provider            = aws.us_east_1
  alarm_name          = "clinic-demo-site-down"
  alarm_description   = "Le site ne repond plus en HTTPS sur /health"
  namespace           = "AWS/Route53"
  metric_name         = "HealthCheckStatus"
  dimensions          = { HealthCheckId = aws_route53_health_check.site.id }
  statistic           = "Minimum"
  period              = 60
  evaluation_periods  = 2
  threshold           = 1
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "breaching"
  alarm_actions       = [aws_sns_topic.alerts_us_east_1.arn]
  ok_actions          = [aws_sns_topic.alerts_us_east_1.arn]
}
