using ClinicBooking.Api.Models;
using Microsoft.AspNetCore.Identity;

namespace ClinicBooking.Api.Auth;

public static class DoctorSeeder
{
    public static async Task SeedDoctorsAsync(IServiceProvider services, IConfiguration configuration)
    {
        if (!configuration.GetValue<bool>("Seed:Enabled"))
        {
            return;
        }

        var password = configuration["Seed:DoctorPassword"];
        if (string.IsNullOrWhiteSpace(password))
        {
            throw new InvalidOperationException(
                "Seed:DoctorPassword est requis lorsque Seed:Enabled vaut true.");
        }

        using var scope = services.CreateScope();
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();

        if (!await roleManager.RoleExistsAsync(AuthRoles.Doctor))
        {
            var roleResult = await roleManager.CreateAsync(new IdentityRole(AuthRoles.Doctor));
            if (!roleResult.Succeeded)
            {
                throw new InvalidOperationException("Impossible de créer le rôle médecin.");
            }
        }

        foreach (var (email, displayName) in new[]
        {
            ("doctor1@clinic.local", "Médecin 1"),
            ("doctor2@clinic.local", "Médecin 2")
        })
        {
            var existing = await userManager.FindByEmailAsync(email);
            if (existing is not null)
            {
                if (!await userManager.IsInRoleAsync(existing, AuthRoles.Doctor))
                {
                    throw new InvalidOperationException(
                        $"Le compte réservé {email} existe déjà sans le rôle médecin; aucun rôle n'a été ajouté automatiquement.");
                }

                continue;
            }

            var doctor = new ApplicationUser { UserName = email, Email = email, EmailConfirmed = true };
            var createResult = await userManager.CreateAsync(doctor, password);
            if (!createResult.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Impossible de créer {displayName} : {string.Join(", ", createResult.Errors.Select(error => error.Code))}.");
            }

            var addRoleResult = await userManager.AddToRoleAsync(doctor, AuthRoles.Doctor);
            if (!addRoleResult.Succeeded)
            {
                await userManager.DeleteAsync(doctor);
                throw new InvalidOperationException($"Impossible d'attribuer le rôle à {displayName}.");
            }
        }
    }
}
