locals {
  # Images : le tag "bootstrap" sert au premier déploiement ; ensuite la pipeline met à jour
  # l'image (tag = SHA du commit) avec `az containerapp update`, et Terraform ignore ce changement.
  api_image = "${azurerm_container_registry.main.login_server}/clinic-api:${var.image_tag}"
  web_image = "${azurerm_container_registry.main.login_server}/clinic-web:${var.image_tag}"

  # Chaîne de connexion PostgreSQL : stockée comme SECRET Container Apps, jamais en clair dans l'env.
  db_connection_string = join(";", [
    "Host=${azurerm_postgresql_flexible_server.main.fqdn}",
    "Port=5432",
    "Database=${azurerm_postgresql_flexible_server_database.app.name}",
    "Username=${var.postgres_admin_login}",
    "Password=${var.postgres_admin_password}",
    "SSL Mode=Require",
  ])
}

locals {
  # Nom d'hôte public de l'API : seule valeur acceptée par le filtrage AllowedHosts.
  api_host = "ca-api-${local.name}.${azurerm_container_app_environment.main.default_domain}"
}

resource "azurerm_log_analytics_workspace" "main" {
  name                = "log-${local.name}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  sku                 = "PerGB2018"
  retention_in_days   = 30
  daily_quota_gb      = 0.5 # plafond de coût (Azure for Students)
  tags                = local.tags
}

resource "azurerm_container_app_environment" "main" {
  name                       = "cae-${local.name}"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = azurerm_resource_group.main.location
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id
  infrastructure_subnet_id   = azurerm_subnet.apps.id
  tags                       = local.tags

  workload_profile {
    name                  = "Consumption"
    workload_profile_type = "Consumption"
  }
}

# Identités managées : chaque app tire son image de l'ACR avec le rôle AcrPull,
# sans mot de passe de registre (le compte admin de l'ACR est désactivé).
resource "azurerm_user_assigned_identity" "api" {
  name                = "id-api-${local.name}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  tags                = local.tags
}

resource "azurerm_user_assigned_identity" "web" {
  name                = "id-web-${local.name}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  tags                = local.tags
}

resource "azurerm_role_assignment" "api_acr_pull" {
  scope                = azurerm_container_registry.main.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.api.principal_id
}

resource "azurerm_role_assignment" "web_acr_pull" {
  scope                = azurerm_container_registry.main.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.web.principal_id
}

resource "azurerm_container_app" "web" {
  name                         = "ca-web-${local.name}"
  resource_group_name          = azurerm_resource_group.main.name
  container_app_environment_id = azurerm_container_app_environment.main.id
  revision_mode                = "Single"
  workload_profile_name        = "Consumption"
  tags                         = local.tags

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.web.id]
  }

  registry {
    server   = azurerm_container_registry.main.login_server
    identity = azurerm_user_assigned_identity.web.id
  }

  ingress {
    external_enabled           = true
    target_port                = 8080
    transport                  = "auto"
    allow_insecure_connections = false # HTTPS uniquement : HTTP est redirigé

    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  template {
    min_replicas = 1
    max_replicas = 2

    container {
      name   = "web"
      image  = local.web_image
      cpu    = 0.25
      memory = "0.5Gi"

      liveness_probe {
        transport = "HTTP"
        path      = "/healthz"
        port      = 8080
      }

      readiness_probe {
        transport = "HTTP"
        path      = "/healthz"
        port      = 8080
      }
    }
  }

  depends_on = [azurerm_role_assignment.web_acr_pull]

  lifecycle {
    ignore_changes = [template[0].container[0].image]
  }
}

resource "azurerm_container_app" "api" {
  name                         = "ca-api-${local.name}"
  resource_group_name          = azurerm_resource_group.main.name
  container_app_environment_id = azurerm_container_app_environment.main.id
  revision_mode                = "Single"
  workload_profile_name        = "Consumption"
  tags                         = local.tags

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.api.id]
  }

  registry {
    server   = azurerm_container_registry.main.login_server
    identity = azurerm_user_assigned_identity.api.id
  }

  # Secrets : valeurs issues de variables Terraform `sensitive` (jamais dans le dépôt).
  secret {
    name  = "db-connection-string"
    value = local.db_connection_string
  }

  secret {
    name  = "jwt-key"
    value = var.jwt_key
  }

  ingress {
    external_enabled           = true
    target_port                = 8080
    transport                  = "auto"
    allow_insecure_connections = false

    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  template {
    min_replicas = 1
    max_replicas = 2

    container {
      name   = "api"
      image  = local.api_image
      cpu    = 0.25
      memory = "0.5Gi"

      env {
        name  = "ASPNETCORE_ENVIRONMENT"
        value = "Production"
      }
      env {
        name        = "ConnectionStrings__Default"
        secret_name = "db-connection-string"
      }
      env {
        name        = "Jwt__Key"
        secret_name = "jwt-key"
      }
      env {
        name  = "Jwt__Issuer"
        value = "ClinicBooking"
      }
      env {
        name  = "Jwt__Audience"
        value = "ClinicBooking"
      }
      env {
        name  = "Database__MigrateOnStartup"
        value = tostring(var.migrate_on_startup)
      }
      # Filtrage des hôtes : seul le nom de domaine Azure de l'API est accepté
      # (appsettings.json n'autorise que localhost, ce qui bloquerait toutes les requêtes).
      env {
        name  = "AllowedHosts"
        value = local.api_host
      }
      # Journalise chaque requête terminée (méthode, chemin, code HTTP) pour les alertes
      # de monitoring.tf. Aucun corps de requête ni en-tête n'est écrit.
      env {
        name  = "Logging__LogLevel__Microsoft.AspNetCore.Hosting.Diagnostics"
        value = "Information"
      }
      # Le site web est la seule origine autorisée par CORS.
      env {
        name  = "Cors__AllowedOrigins__0"
        value = "https://${azurerm_container_app.web.ingress[0].fqdn}"
      }

      liveness_probe {
        transport = "HTTP"
        path      = "/health"
        port      = 8080
        # Les sondes appellent le pod directement (Host = IP du pod par défaut) :
        # sans ce header, AllowedHosts répondrait 400 et la révision ne serait jamais prête.
        header {
          name  = "Host"
          value = local.api_host
        }
      }

      readiness_probe {
        transport = "HTTP"
        path      = "/health"
        port      = 8080
        # Les sondes appellent le pod directement (Host = IP du pod par défaut) :
        # sans ce header, AllowedHosts répondrait 400 et la révision ne serait jamais prête.
        header {
          name  = "Host"
          value = local.api_host
        }
      }

      startup_probe {
        transport = "HTTP"
        path      = "/health"
        port      = 8080
        # Les sondes appellent le pod directement (Host = IP du pod par défaut) :
        # sans ce header, AllowedHosts répondrait 400 et la révision ne serait jamais prête.
        header {
          name  = "Host"
          value = local.api_host
        }
      }
    }
  }

  depends_on = [
    azurerm_role_assignment.api_acr_pull,
    azurerm_postgresql_flexible_server_database.app,
  ]

  lifecycle {
    ignore_changes = [template[0].container[0].image]
  }
}
