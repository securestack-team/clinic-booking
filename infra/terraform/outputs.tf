output "resource_group_name" {
  value = azurerm_resource_group.main.name
}

output "acr_login_server" {
  description = "Adresse du registre, utilisée par la pipeline pour pousser l'image."
  value       = azurerm_container_registry.main.login_server
}

output "api_url" {
  description = "URL HTTPS de l'API (à mettre dans la variable de repo API_URL)."
  value       = "https://${azurerm_container_app.api.ingress[0].fqdn}"
}

output "web_url" {
  description = "URL HTTPS du site web."
  value       = "https://${azurerm_container_app.web.ingress[0].fqdn}"
}

output "api_container_app_name" {
  value = azurerm_container_app.api.name
}

output "web_container_app_name" {
  value = azurerm_container_app.web.name
}
