variable "project" {
  description = "Nom court du projet, utilisé dans le nom des ressources."
  type        = string
  default     = "clinicbooking"

  validation {
    condition     = can(regex("^[a-z0-9]{3,16}$", var.project))
    error_message = "3 à 16 caractères, minuscules et chiffres uniquement (contrainte des noms ACR)."
  }
}

variable "environment" {
  description = "Environnement : staging ou prod."
  type        = string
  default     = "staging"

  validation {
    condition     = contains(["staging", "prod"], var.environment)
    error_message = "environment doit valoir staging ou prod."
  }
}

variable "location" {
  description = "Région Azure."
  type        = string
  default     = "francecentral"
}

variable "tags" {
  description = "Tags supplémentaires appliqués à toutes les ressources."
  type        = map(string)
  default     = {}
}

variable "postgres_admin_login" {
  description = "Administrateur PostgreSQL."
  type        = string
  default     = "clinicadmin"
}

variable "postgres_admin_password" {
  description = "Mot de passe PostgreSQL. Fourni par TF_VAR_postgres_admin_password, jamais commité."
  type        = string
  sensitive   = true

  validation {
    # Pas de ; ni de guillemets : le mot de passe est inséré dans une chaîne de connexion.
    condition     = can(regex("^[A-Za-z0-9_.-]{16,64}$", var.postgres_admin_password))
    error_message = "16 à 64 caractères parmi A-Z a-z 0-9 _ . - uniquement."
  }
}

variable "jwt_key" {
  description = "Clé de signature JWT (32 caractères minimum). Fournie par TF_VAR_jwt_key, jamais commitée."
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.jwt_key) >= 32
    error_message = "La clé JWT doit contenir au moins 32 caractères."
  }
}

variable "image_tag" {
  description = "Tag des images pour le premier déploiement (ensuite la pipeline utilise le SHA du commit)."
  type        = string
  default     = "bootstrap"
}

variable "migrate_on_startup" {
  description = "Applique les migrations EF Core au démarrage de l'API (staging)."
  type        = bool
  default     = true
}

variable "budget_amount" {
  description = "Budget mensuel en USD avant alerte."
  type        = number
  default     = 30
}

variable "budget_start_date" {
  description = "Début de la période de budget : doit être le 1er d'un mois, au format RFC3339."
  type        = string
  default     = "2026-12-01T00:00:00Z"
}

variable "budget_alert_emails" {
  description = "Adresses qui reçoivent les alertes de budget (à fournir dans un .tfvars non commité)."
  type        = list(string)
}

variable "alert_401_threshold" {
  description = "Nombre de réponses 401 en 5 minutes au-delà duquel une alerte est envoyée."
  type        = number
  default     = 10
}

variable "alert_403_threshold" {
  description = "Nombre de réponses 403 en 5 minutes au-delà duquel une alerte est envoyée."
  type        = number
  default     = 10
}

variable "alert_5xx_threshold" {
  description = "Nombre de réponses 5xx en 5 minutes au-delà duquel une alerte est envoyée."
  type        = number
  default     = 3
}
