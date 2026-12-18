using System.Security.Cryptography;
using ClinicBooking.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace ClinicBooking.Api.Tests;

/// <summary>
/// Hôte de test commun : fournit les réglages que l'API exige au démarrage
/// (base de données et JWT). La clé JWT est générée à chaque exécution : aucune clé dans le code.
/// </summary>
public class TestApplicationFactory : WebApplicationFactory<Program>
{
    private static readonly string JwtTestKey = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
    private readonly int _authPermitLimit;
    private readonly string _databaseName = $"clinic-booking-tests-{Guid.NewGuid():N}";

    // Keep unrelated integration tests below the threshold; rate-limit tests opt in to their own limit.
    public TestApplicationFactory() : this(1000)
    {
    }

    internal TestApplicationFactory(int authPermitLimit)
    {
        _authPermitLimit = authPermitLimit;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("ConnectionStrings:Default", "Host=localhost;Database=clinic_booking_test");
        builder.UseSetting("Jwt:Key", JwtTestKey);
        builder.UseSetting("Jwt:Issuer", "ClinicBooking.Tests");
        builder.UseSetting("Jwt:Audience", "ClinicBooking.Tests");
        builder.UseSetting("RateLimiting:Auth:PermitLimit", _authPermitLimit.ToString());
        builder.UseSetting("RateLimiting:Auth:WindowSeconds", "60");
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IDbContextOptionsConfiguration<ClinicBookingDbContext>>();
            services.RemoveAll<DbContextOptions<ClinicBookingDbContext>>();
            services.RemoveAll<ClinicBookingDbContext>();
            services.AddDbContext<ClinicBookingDbContext>(options =>
                options.UseInMemoryDatabase(_databaseName));
        });
    }
}

/// <summary>
/// Hôte de test avec une base EF Core en mémoire à la place de PostgreSQL, pour tester
/// l'inscription et la connexion de bout en bout (Identity, rôles, JWT).
/// </summary>
public sealed class AuthTestApplicationFactory : TestApplicationFactory
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureServices(services =>
        {
            var toRemove = services.Where(d =>
                d.ServiceType == typeof(DbContextOptions<ClinicBookingDbContext>) ||
                d.ServiceType == typeof(IDbContextOptionsConfiguration<ClinicBookingDbContext>)).ToList();
            foreach (var descriptor in toRemove)
            {
                services.Remove(descriptor);
            }

            var databaseName = $"auth-tests-{Guid.NewGuid():N}";
            services.AddDbContext<ClinicBookingDbContext>(options => options.UseInMemoryDatabase(databaseName));
        });
    }
}
