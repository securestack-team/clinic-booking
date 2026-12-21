terraform {
  required_version = ">= 1.9"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # State local (jamais commité, voir .gitignore) : environnement de démonstration à une seule personne.
}

provider "aws" {
  region = var.region
  # Identifiants temporaires de la console (aws login) : aucune clé d'accès stockée.

  default_tags {
    tags = {
      Project     = "clinic-booking"
      Environment = "demo"
      ManagedBy   = "terraform"
    }
  }
}
