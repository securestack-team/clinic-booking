using System.Diagnostics;
using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ClinicBooking.Api.Auth;
using ClinicBooking.Api.Data;
using ClinicBooking.Api.Models;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace ClinicBooking.Api.Tests.Security;

/// <summary>
/// Contrat du 30 novembre : véritables endpoints, authentification JWT et contrôle de
/// propriété. Chaque cas dispose de sa base et de ses compteurs de débit isolés.
/// Aucun endpoint ni gestionnaire d'authentification factice n'est ajouté aux tests.
/// </summary>
[Trait("Category", "Security")]
public sealed class AppointmentSecurityTests : IDisposable
{
    private readonly AuthTestApplicationFactory _application = new();
    private readonly WebApplicationFactory<Program> _factory;
    private readonly string _password = "Aa1!" + Convert.ToHexString(RandomNumberGenerator.GetBytes(24));

    public AppointmentSecurityTests()
    {
        _factory = _application.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Seed:Enabled", "false");
            builder.UseSetting("Database:MigrateOnStartup", "false");
            builder.UseSetting("RateLimiting:Auth:PermitLimit", "5");
            builder.UseSetting("RateLimiting:Auth:WindowSeconds", "60");
            builder.ConfigureServices(services =>
                services.AddSingleton<IStartupFilter, FixedClientIpStartupFilter>());
        });
    }

    [Fact]
    public async Task List_WithoutToken_Returns401()
    {
        using var client = _factory.CreateClient();
        using var response = await client.GetAsync("/api/appointments");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task List_WithWrongSigningKeyOrExpiredToken_Returns401(bool expired)
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        using var client = ClientFor(patient, AuthRoles.Patient);
        using var valid = await client.GetAsync("/api/appointments");
        Assert.Equal(HttpStatusCode.OK, valid.StatusCode); // prouve que la route fonctionne

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer", InvalidToken(patient.Id, expired));
        using var invalid = await client.GetAsync("/api/appointments");
        Assert.Equal(HttpStatusCode.Unauthorized, invalid.StatusCode);
    }

    [Fact]
    public async Task Read_AnotherPatientsAppointment_Returns404()
    {
        var attacker = await CreateUserAsync(AuthRoles.Patient);
        var owner = await CreateUserAsync(AuthRoles.Patient);
        var doctor = await CreateUserAsync(AuthRoles.Doctor);
        var appointment = await AddAppointmentAsync(owner, doctor);

        using var ownerClient = ClientFor(owner, AuthRoles.Patient);
        await AssertOwnerCanReadAsync(ownerClient, appointment);
        using var attackerClient = ClientFor(attacker, AuthRoles.Patient);
        using var response = await attackerClient.GetAsync($"/api/appointments/{appointment.Id}");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        await AssertNoForeignDataAsync(response, appointment);
    }

    [Fact]
    public async Task Cancel_AnotherPatientsAppointment_Returns404AndLeavesItUnchanged()
    {
        var attacker = await CreateUserAsync(AuthRoles.Patient);
        var owner = await CreateUserAsync(AuthRoles.Patient);
        var doctor = await CreateUserAsync(AuthRoles.Doctor);
        var foreign = await AddAppointmentAsync(owner, doctor);
        var own = await AddAppointmentAsync(attacker, doctor, DateTimeOffset.UtcNow.AddDays(3));

        using var ownerClient = ClientFor(owner, AuthRoles.Patient);
        await AssertOwnerCanReadAsync(ownerClient, foreign);
        using var attackerClient = ClientFor(attacker, AuthRoles.Patient);
        // Un DELETE absent ne doit pas faire passer le test BOLA par un simple 404.
        using var allowed = await attackerClient.DeleteAsync($"/api/appointments/{own.Id}");
        Assert.Equal(HttpStatusCode.NoContent, allowed.StatusCode);
        var cancelled = await FindAppointmentAsync(own.Id);
        Assert.NotNull(cancelled);
        Assert.Equal(AppointmentStatus.Cancelled, cancelled.Status);

        using var denied = await attackerClient.DeleteAsync($"/api/appointments/{foreign.Id}");
        Assert.Equal(HttpStatusCode.NotFound, denied.StatusCode);
        await AssertNoForeignDataAsync(denied, foreign);
        var stored = await FindAppointmentAsync(foreign.Id);
        Assert.NotNull(stored);
        Assert.Equal(foreign.Status, stored.Status);
        Assert.Equal(foreign.PatientId, stored.PatientId);
        Assert.Equal(foreign.DoctorId, stored.DoctorId);
        Assert.Equal(foreign.ScheduledAt, stored.ScheduledAt);
        await AssertOwnerCanReadAsync(ownerClient, foreign);
    }

    [Fact]
    public async Task List_ContainsOwnAppointmentAndNoOtherPatientsData()
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        var other = await CreateUserAsync(AuthRoles.Patient);
        var doctor = await CreateUserAsync(AuthRoles.Doctor);
        var own = await AddAppointmentAsync(patient, doctor);
        var foreign = await AddAppointmentAsync(other, doctor);

        using var client = ClientFor(patient, AuthRoles.Patient);
        using var response = await client.GetAsync("/api/appointments");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var rows = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Array, rows.ValueKind);
        var ids = rows.EnumerateArray().Select(row => row.GetProperty("id").GetGuid()).ToArray();
        Assert.Contains(own.Id, ids); // une liste vide ne suffit pas à prouver le filtrage
        Assert.DoesNotContain(foreign.Id, ids);
        Assert.All(rows.EnumerateArray(), row =>
            Assert.Equal(patient.Id, row.GetProperty("patientId").GetString()));
    }

    [Fact]
    public async Task Create_WithForgedPatientId_UsesTheAuthenticatedPatient()
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        var other = await CreateUserAsync(AuthRoles.Patient);
        var doctor = await CreateUserAsync(AuthRoles.Doctor);
        using var client = ClientFor(patient, AuthRoles.Patient);
        using var response = await client.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = doctor.Id,
            scheduledAt = DateTimeOffset.UtcNow.AddDays(2),
            patientId = other.Id,
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(patient.Id, body.GetProperty("patientId").GetString());
        var stored = await FindAppointmentAsync(body.GetProperty("id").GetGuid());
        Assert.NotNull(stored);
        Assert.Equal(patient.Id, stored.PatientId);
    }

    [Fact]
    public async Task Create_AsDoctor_Returns403WhilePatientCanCreate()
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        var doctor = await CreateUserAsync(AuthRoles.Doctor);
        using var patientClient = ClientFor(patient, AuthRoles.Patient);
        using var allowed = await patientClient.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = doctor.Id, scheduledAt = DateTimeOffset.UtcNow.AddDays(2),
        });
        Assert.Equal(HttpStatusCode.Created, allowed.StatusCode);

        using var doctorClient = ClientFor(doctor, AuthRoles.Doctor);
        using var denied = await doctorClient.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = doctor.Id, scheduledAt = DateTimeOffset.UtcNow.AddDays(3),
        });
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
    }

    [Theory]
    [InlineData("past-date")]
    [InlineData("unknown-doctor")]
    [InlineData("missing-date")]
    [InlineData("missing-doctor")]
    public async Task Create_WithInvalidInput_Returns400(string invalidCase)
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        var doctor = await CreateUserAsync(AuthRoles.Doctor);
        using var client = ClientFor(patient, AuthRoles.Patient);
        var body = new Dictionary<string, object>
        {
            ["doctorId"] = doctor.Id,
            ["scheduledAt"] = DateTimeOffset.UtcNow.AddDays(2),
        };
        using var valid = await client.PostAsJsonAsync("/api/appointments", body);
        Assert.Equal(HttpStatusCode.Created, valid.StatusCode);

        switch (invalidCase)
        {
            case "past-date": body["scheduledAt"] = DateTimeOffset.UtcNow.AddDays(-1); break;
            case "unknown-doctor": body["doctorId"] = Guid.NewGuid().ToString(); break;
            case "missing-date": body.Remove("scheduledAt"); break;
            case "missing-doctor": body.Remove("doctorId"); break;
        }
        using var invalid = await client.PostAsJsonAsync("/api/appointments", body);
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
    }

    [Fact]
    public async Task Create_SameDoctorAndSlotTwice_Returns409AndDoesNotDuplicate()
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        var doctor = await CreateUserAsync(AuthRoles.Doctor);
        using var client = ClientFor(patient, AuthRoles.Patient);
        var request = new { doctorId = doctor.Id, scheduledAt = DateTimeOffset.UtcNow.AddDays(2) };
        using var first = await client.PostAsJsonAsync("/api/appointments", request);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        using var duplicate = await client.PostAsJsonAsync("/api/appointments", request);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ClinicBookingDbContext>();
        Assert.Equal(1, await db.Appointments.CountAsync(a =>
            a.DoctorId == doctor.Id && a.ScheduledAt == request.scheduledAt && a.Status != AppointmentStatus.Cancelled));
    }

    [Fact]
    public async Task Login_SixthAttemptFromSameIp_Returns429()
    {
        var patient = await CreateUserAsync(AuthRoles.Patient);
        using var client = _factory.CreateClient();
        var watch = Stopwatch.StartNew();
        var wrongPassword = "Bb2!" + Guid.NewGuid().ToString("N");
        for (var attempt = 0; attempt < 5; attempt++)
        {
            using var response = await client.PostAsJsonAsync("/api/auth/login", new
            {
                email = patient.Email, password = wrongPassword,
            });
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        }
        using var limited = await client.PostAsJsonAsync("/api/auth/login", new
        {
            email = patient.Email, password = wrongPassword,
        });
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
        Assert.True(watch.Elapsed < TimeSpan.FromSeconds(60), "Les six tentatives doivent rester dans la même fenêtre.");
    }

    private async Task<ApplicationUser> CreateUserAsync(string role)
    {
        using var scope = _factory.Services.CreateScope();
        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        if (!await roles.RoleExistsAsync(role))
            AssertSucceeded(await roles.CreateAsync(new IdentityRole(role)));
        var email = $"security-{Guid.NewGuid():N}@example.com";
        var user = new ApplicationUser { UserName = email, Email = email };
        AssertSucceeded(await users.CreateAsync(user, _password));
        AssertSucceeded(await users.AddToRoleAsync(user, role));
        return user;
    }

    private static void AssertSucceeded(IdentityResult result) =>
        Assert.True(result.Succeeded, string.Join(", ", result.Errors.Select(error => error.Code)));

    private HttpClient ClientFor(ApplicationUser user, string role)
    {
        var client = _factory.CreateClient();
        var tokens = _factory.Services.GetRequiredService<JwtTokenService>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.CreateToken(user, role).AccessToken);
        return client;
    }

    private string InvalidToken(string userId, bool expired)
    {
        var options = _factory.Services.GetRequiredService<IOptions<JwtOptions>>().Value;
        var key = expired ? options.Key : Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
        var now = DateTime.UtcNow;
        var token = new JwtSecurityToken(
            issuer: options.Issuer,
            audience: options.Audience,
            claims: new[] { new Claim(JwtRegisteredClaimNames.Sub, userId),
                new Claim(ClaimTypes.NameIdentifier, userId), new Claim(ClaimTypes.Role, AuthRoles.Patient) },
            notBefore: now.AddHours(-2),
            expires: expired ? now.AddHours(-1) : now.AddMinutes(15),
            signingCredentials: new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)), SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    private async Task<Appointment> AddAppointmentAsync(ApplicationUser patient, ApplicationUser doctor, DateTimeOffset? date = null)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ClinicBookingDbContext>();
        var appointment = new Appointment { Id = Guid.NewGuid(), PatientId = patient.Id,
            DoctorId = doctor.Id, ScheduledAt = date ?? DateTimeOffset.UtcNow.AddDays(2) };
        db.Appointments.Add(appointment);
        await db.SaveChangesAsync();
        return appointment;
    }

    private async Task<Appointment?> FindAppointmentAsync(Guid id)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ClinicBookingDbContext>();
        return await db.Appointments.AsNoTracking().SingleOrDefaultAsync(a => a.Id == id);
    }

    private static async Task AssertOwnerCanReadAsync(HttpClient client, Appointment appointment)
    {
        using var response = await client.GetAsync($"/api/appointments/{appointment.Id}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(appointment.Id, body.GetProperty("id").GetGuid());
        Assert.Equal(appointment.PatientId, body.GetProperty("patientId").GetString());
    }

    private static async Task AssertNoForeignDataAsync(HttpResponseMessage response, Appointment appointment)
    {
        // Un NotFound(entity) pourrait renvoyer 404 tout en exposant les données.
        // L'identifiant demandé peut légitimement figurer dans ProblemDetails.instance.
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain(appointment.PatientId, body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(appointment.DoctorId, body, StringComparison.OrdinalIgnoreCase);
    }

    private sealed class FixedClientIpStartupFilter : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            // Adresse de documentation : fixe seulement le pair réseau du TestServer,
            // sans modifier le vrai middleware de limitation de débit de l'application.
            app.Use((HttpContext context, RequestDelegate nextMiddleware) =>
            {
                context.Connection.RemoteIpAddress = IPAddress.Parse("192.0.2.42");
                return nextMiddleware(context);
            });
            next(app);
        };
    }

    public void Dispose()
    {
        _factory.Dispose();
        _application.Dispose();
    }
}
