output "url" {
  description = "Adresse publique du site."
  value       = "https://${local.site_host}"
}

output "instance_id" {
  description = "Pour se connecter : aws ssm start-session --target <instance_id>"
  value       = aws_instance.demo.id
}
