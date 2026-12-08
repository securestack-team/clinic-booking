# Monitoring continu : alertes Azure Monitor sur les journaux de l'API (Log Analytics).
# L'API écrit une ligne « Request finished ... - <code> » par requête
# (voir la variable Logging__LogLevel__Microsoft.AspNetCore.Hosting.Diagnostics).
# Chaque règle compte les réponses d'un type sur 5 minutes et envoie un e-mail.

locals {
  api_requests_query = <<-KQL
    ContainerAppConsoleLogs_CL
    | where ContainerAppName_s == "${azurerm_container_app.api.name}"
    | where Log_s has "Request finished"
    | extend status = toint(extract(@" - (\d{3}) ", 1, Log_s))
  KQL

  security_alerts = {
    # Plusieurs échecs d'authentification : force brute ou credential stuffing.
    "auth-failures-401" = {
      description = "Pic de réponses 401 : tentative de force brute probable sur /api/auth/login."
      filter      = "| where status == 401"
      threshold   = var.alert_401_threshold
      severity    = 2
    }
    # Accès refusés : tentative d'accès à une ressource d'un autre rôle.
    "access-denied-403" = {
      description = "Pic de réponses 403 : tentatives d'accès hors du rôle de l'utilisateur."
      filter      = "| where status == 403"
      threshold   = var.alert_403_threshold
      severity    = 2
    }
    # Le rate limiting s'est déclenché au moins une fois : quelqu'un martèle le login.
    "rate-limit-429" = {
      description = "Le rate limiting a rejeté des requêtes (429) : attaque automatisée probable."
      filter      = "| where status == 429"
      threshold   = 0
      severity    = 1
    }
    # Erreurs serveur : panne ou exploitation qui fait planter l'API.
    "server-errors-5xx" = {
      description = "Erreurs 5xx de l'API : incident ou tentative d'exploitation."
      filter      = "| where status >= 500"
      threshold   = var.alert_5xx_threshold
      severity    = 1
    }
  }
}

resource "azurerm_monitor_action_group" "security" {
  name                = "ag-security-${local.name}"
  resource_group_name = azurerm_resource_group.main.name
  short_name          = "secalerts"
  tags                = local.tags

  dynamic "email_receiver" {
    for_each = var.budget_alert_emails
    content {
      name                    = "email-${email_receiver.key}"
      email_address           = email_receiver.value
      use_common_alert_schema = true
    }
  }
}

resource "azurerm_monitor_scheduled_query_rules_alert_v2" "security" {
  for_each = local.security_alerts

  name                = "alert-${each.key}-${local.name}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  description         = each.value.description
  severity            = each.value.severity
  scopes              = [azurerm_log_analytics_workspace.main.id]

  evaluation_frequency = "PT5M"
  window_duration      = "PT5M"

  criteria {
    query                   = "${local.api_requests_query}${each.value.filter}"
    time_aggregation_method = "Count"
    operator                = "GreaterThan"
    threshold               = each.value.threshold

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.security.id]
  }

  auto_mitigation_enabled = true
  tags                    = local.tags
}

# Disponibilité : un conteneur de l'API redémarre en boucle (crash, sonde /health en échec).
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "api_restarts" {
  name                = "alert-api-restarts-${local.name}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  description         = "Le conteneur de l'API redémarre ou échoue à ses sondes de santé."
  severity            = 1
  scopes              = [azurerm_log_analytics_workspace.main.id]

  evaluation_frequency = "PT5M"
  window_duration      = "PT15M"

  criteria {
    query                   = <<-KQL
      ContainerAppSystemLogs_CL
      | where ContainerAppName_s == "${azurerm_container_app.api.name}"
      | where Reason_s in ("BackOff", "ContainerTerminated", "ProbeFailed", "ContainerCrashing")
    KQL
    time_aggregation_method = "Count"
    operator                = "GreaterThan"
    threshold               = 2

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.security.id]
  }

  auto_mitigation_enabled = true
  tags                    = local.tags
}
