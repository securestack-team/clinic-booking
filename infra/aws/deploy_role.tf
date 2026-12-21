# Déploiement continu depuis GitHub Actions, sans aucune clé AWS stockée :
# le workflow obtient par OIDC un jeton temporaire pour ce rôle, accepté seulement depuis
# l'environnement GitHub `aws-demo` du dépôt (lui-même restreint à la branche main).
# Le rôle ne peut qu'envoyer une commande au serveur de démonstration et en lire le résultat.

variable "github_repository" {
  description = "Dépôt autorisé à déployer, sous la forme du sujet OIDC immuable de GitHub (organisation@id/dépôt@id) : un dépôt renommé ou recréé sous le même nom n'obtient pas le rôle."
  type        = string
  default     = "securestack-team@341642887/clinic-booking@1416064757"
}

variable "github_environment" {
  description = "Environnement GitHub autorisé (restreint à main dans les réglages du dépôt)."
  type        = string
  default     = "aws-demo"
}

# Le fournisseur OIDC de GitHub existe déjà dans le compte : on le réutilise.
data "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"
}

resource "aws_iam_role" "deploy" {
  name                 = "clinic-demo-github-deploy"
  max_session_duration = 3600
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = data.aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = "repo:${var.github_repository}:environment:${var.github_environment}"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "deploy" {
  name = "clinic-demo-deploy"
  role = aws_iam_role.deploy.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "RunDeployCommandOnDemoServerOnly"
        Effect = "Allow"
        Action = "ssm:SendCommand"
        Resource = [
          aws_instance.demo.arn,
          "arn:aws:ssm:${var.region}::document/AWS-RunShellScript",
        ]
      },
      {
        # Ces actions de lecture n'acceptent pas de restriction par ressource.
        Sid      = "ReadCommandResult"
        Effect   = "Allow"
        Action   = ["ssm:GetCommandInvocation", "ssm:ListCommandInvocations"]
        Resource = "*"
      },
    ]
  })
}

output "deploy_role_arn" {
  description = "À enregistrer dans la variable de dépôt AWS_DEPLOY_ROLE_ARN."
  value       = aws_iam_role.deploy.arn
}
