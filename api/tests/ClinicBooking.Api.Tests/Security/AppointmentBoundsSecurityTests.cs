using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using ClinicBooking.Api.Appointments;
using ClinicBooking.Api.Auth;
using ClinicBooking.Api.Data;
using ClinicBooking.Api.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace ClinicBooking.Api.Tests.Security;

/// <summary>Contrôles de la PR #87 : bornes, BOLA entre pages et quotas indépendants.</summary>
[Trait("Category", "Security")]
public sealed class AppointmentBoundsSecurityTests : IDisposable
{
    private readonly AuthTestApplicationFactory _application = new();
    private readonly WebApplicationFactory<Program> _factory;
    private readonly string _password = "Aa1!" + Convert.ToHexString(RandomNumberGenerator.GetBytes(24));

    public AppointmentBoundsSecurityTests()
    {
        _factory = _application.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Seed:Enabled", "false");
            builder.UseSetting("Database:MigrateOnStartup", "false");
            builder.UseSetting("RateLimiting:Appointments:PermitLimit", "2");
            builder.UseSetting("RateLimiting:Appointments:WindowSeconds", "60");
        });
    }

    [Fact]
    public async Task List_DefaultAndMaximumPageSizes_AreEnforced()
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        var doctor = await CreateUserAsync(AuthRoles.Doctor);
        await SeedAsync(Enumerable.Range(1, 120).Select(i => Row(i, patient.User.Id, doctor.User.Id)));
        using var client = ClientFor(patient.Token);

        using var defaultPage = await client.GetAsync("/api/appointments");
        using var maximumPage = await client.GetAsync("/api/appointments?pageSize=100");

        Assert.Equal(HttpStatusCode.OK, defaultPage.StatusCode);
        Assert.Equal(HttpStatusCode.OK, maximumPage.StatusCode);
        Assert.Equal(50, (await defaultPage.Content.ReadFromJsonAsync<List<AppointmentDto>>())!.Count);
        Assert.Equal(100, (await maximumPage.Content.ReadFromJsonAsync<List<AppointmentDto>>())!.Count);
    }

    [Fact]
    public async Task List_PaginatesAfterOwnershipFilter_AndOrdersDateTiesById()
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        var other = await CreateUserAsync(AuthRoles.Patient);
        var doctor = await CreateUserAsync(AuthRoles.Doctor);
        var ownIds = new[] { 20, 40, 60, 80 };
        // Des lignes étrangères s'intercalent avant chaque ligne autorisée.
        // Filtrer après Skip/Take produirait une page vide ou incomplète.
        var own = ownIds.Select(i => Row(i, patient.User.Id, doctor.User.Id));
        var foreign = new[] { 10, 30, 50, 70 }.Select(i => Row(i, other.User.Id, doctor.User.Id));
        await SeedAsync(own.Concat(foreign).Reverse());
        using var client = ClientFor(patient.Token);
        using var first = await client.GetAsync("/api/appointments?page=1&pageSize=2");
        using var second = await client.GetAsync("/api/appointments?page=2&pageSize=2");

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        var a = await first.Content.ReadFromJsonAsync<List<AppointmentDto>>();
        var b = await second.Content.ReadFromJsonAsync<List<AppointmentDto>>();
        Assert.NotNull(a);
        Assert.NotNull(b);
        Assert.Equal(new[] { Id(20), Id(40) }, a.Select(x => x.Id));
        Assert.Equal(new[] { Id(60), Id(80) }, b.Select(x => x.Id));
        Assert.All(a.Concat(b), x => Assert.Equal(patient.User.Id, x.PatientId));
    }

    [Theory]
    [InlineData("page=0&pageSize=50")]
    [InlineData("page=-1&pageSize=50")]
    [InlineData("page=1&pageSize=0")]
    [InlineData("page=1&pageSize=101")]
    [InlineData("page=102&pageSize=100")]
    [InlineData("page=2147483647&pageSize=100")]
    public async Task List_OutOfBoundsOrOverflowingPagination_Returns400(string query)
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        using var client = ClientFor(patient.Token);
        // Contrôle positif : route réelle accessible avant la valeur hostile.
        using var valid = await client.GetAsync("/api/appointments?page=101&pageSize=100");
        Assert.Equal(HttpStatusCode.OK, valid.StatusCode); // offset maximal autorisé = 10 000
        using var invalid = await client.GetAsync("/api/appointments?" + query);
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
    }

    [Fact]
    public async Task AppointmentQuota_IsPartitionedByUser_OnTheSameConnection()
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        var other = await CreateUserAsync(AuthRoles.Patient);
        using var client = ClientFor(patient.Token);
        using var first = await client.GetAsync("/api/appointments");
        using var second = await client.GetAsync("/api/appointments");
        using var blocked = await client.GetAsync("/api/appointments");
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, blocked.StatusCode);

        // Même client et même connexion TestServer : le quota de A ne bloque pas B.
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", other.Token);
        using var independent = await client.GetAsync("/api/appointments");
        Assert.Equal(HttpStatusCode.OK, independent.StatusCode);
    }

    [Fact]
    public async Task UnauthenticatedRequests_DoNotConsumeTheAuthenticatedUsersQuota()
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        using var client = _factory.CreateClient();
        for (var attempt = 0; attempt < 3; attempt++)
        {
            using var anonymous = await client.GetAsync("/api/appointments");
            Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
        }
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", patient.Token);
        using var first = await client.GetAsync("/api/appointments");
        using var second = await client.GetAsync("/api/appointments");
        using var blocked = await client.GetAsync("/api/appointments");
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, blocked.StatusCode);
    }

    private static Guid Id(int number) => Guid.Parse($"00000000-0000-0000-0000-{number:D12}");

    private static Appointment Row(int number, string patientId, string doctorId) => new()
    {
        Id = Id(number), PatientId = patientId, DoctorId = doctorId,
        ScheduledAt = new DateTimeOffset(2030, 1, 1, 9, 0, 0, TimeSpan.Zero),
        // Les lignes annulées peuvent légitimement partager une date/médecin,
        // contrairement aux créneaux actifs protégés par l'index PostgreSQL.
        Status = AppointmentStatus.Cancelled
    };

    private async Task SeedAsync(IEnumerable<Appointment> rows)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ClinicBookingDbContext>();
        db.Appointments.AddRange(rows);
        await db.SaveChangesAsync();
    }

    private async Task<(ApplicationUser User, string Token)> CreateUserAsync(string role)
    {
        using var scope = _factory.Services.CreateScope();
        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        if (!await roles.RoleExistsAsync(role)) Assert.True((await roles.CreateAsync(new IdentityRole(role))).Succeeded);
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var email = $"bounds-{Guid.NewGuid():N}@example.test";
        var user = new ApplicationUser { UserName = email, Email = email };
        Assert.True((await users.CreateAsync(user, _password)).Succeeded);
        Assert.True((await users.AddToRoleAsync(user, role)).Succeeded);
        var token = scope.ServiceProvider.GetRequiredService<JwtTokenService>().CreateToken(user, role).AccessToken;
        return (user, token);
    }

    private HttpClient ClientFor(string token)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    public void Dispose()
    {
        _factory.Dispose();
        _application.Dispose();
    }
}
