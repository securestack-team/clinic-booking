variable "region" {
  description = "Région AWS (Stockholm : la plus proche avec des instances t3 bon marché)."
  type        = string
  default     = "eu-north-1"
}

variable "instance_type" {
  description = "2 Go de RAM suffisent pour compiler l'API .NET avec 2 Go de swap."
  type        = string
  default     = "t3.small"
}

variable "git_ref" {
  description = "Branche ou tag du dépôt public déployé sur le serveur."
  type        = string
  default     = "main"
}
