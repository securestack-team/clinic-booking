using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using ClinicBooking.Api.Appointments;
using ClinicBooking.Api.Auth;
using ClinicBooking.Api.Data;
using ClinicBooking.Api.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

namespace ClinicBooking.Api.Tests;

public sealed class AppointmentConcurrencyPostgresTests
{
    private const string TestSigningKey = "postgres-concurrency-test-key-at-least-32-bytes";
    private const string ConnectionStringEnvironmentVariable = "CLINICBOOKING_TEST_POSTGRES";

    [PostgresFact]
    public async Task ConcurrentBookingsForTheSameDoctorSlot_OnlyOneIsCreated_AndCancelledSlotCanBeRebooked()
    {
        var baseConnectionString = Environment.GetEnvironmentVariable(ConnectionStringEnvironmentVariable);
        if (string.IsNullOrWhiteSpace(baseConnectionString))
        {
            throw new InvalidOperationException(
                $"Set {ConnectionStringEnvironmentVariable} before running this PostgreSQL integration test.");
        }

        var schema = $"appointment_concurrency_{Guid.NewGuid():N}";
        await CreateSchemaAsync(baseConnectionString, schema);
        var databaseConnectionString = new NpgsqlConnectionStringBuilder(baseConnectionString)
        {
            Pooling = false,
            SearchPath = schema
        }.ConnectionString;
        var factory = new PostgresTestApplicationFactory(databaseConnectionString);

        try
        {
            using var client = factory.CreateClient();
            var (patientId, doctorId, token) = await CreatePatientAndDoctorAsync(factory);
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            var slot = DateTimeOffset.UtcNow.AddDays(4);
            var request = new { doctorId, scheduledAt = slot };

            var responses = await Task.WhenAll(
                client.PostAsJsonAsync("/api/appointments", request),
                client.PostAsJsonAsync("/api/appointments", request));

            Assert.Single(responses, response => response.StatusCode == HttpStatusCode.Created);
            Assert.Single(responses, response => response.StatusCode == HttpStatusCode.Conflict);

            var createdResponse = responses.Single(response => response.StatusCode == HttpStatusCode.Created);
            var createdAppointment = await createdResponse.Content.ReadFromJsonAsync<AppointmentDto>();
            Assert.NotNull(createdAppointment);
            Assert.Equal(patientId, createdAppointment.PatientId);

            using (var scope = factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<ClinicBookingDbContext>();
                var activeCount = await db.Appointments.CountAsync(appointment =>
                    appointment.DoctorId == doctorId &&
                    appointment.ScheduledAt == slot &&
                    appointment.Status != AppointmentStatus.Cancelled);
                Assert.Equal(1, activeCount);
            }

            using var cancelResponse = await client.DeleteAsync($"/api/appointments/{createdAppointment.Id}");
            using var rebookResponse = await client.PostAsJsonAsync("/api/appointments", request);
            Assert.Equal(HttpStatusCode.NoContent, cancelResponse.StatusCode);
            Assert.Equal(HttpStatusCode.Created, rebookResponse.StatusCode);

            foreach (var response in responses)
            {
                response.Dispose();
            }
        }
        finally
        {
            await factory.DisposeAsync();
            await DropSchemaAsync(baseConnectionString, schema);
        }
    }

    private static async Task<(string PatientId, string DoctorId, string Token)> CreatePatientAndDoctorAsync(
        PostgresTestApplicationFactory factory)
    {
        using var scope = factory.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();

        foreach (var role in new[] { AuthRoles.Patient, AuthRoles.Doctor })
        {
            var roleResult = await roleManager.CreateAsync(new IdentityRole(role));
            Assert.True(roleResult.Succeeded);
        }

        var patient = await CreateUserAsync(userManager, AuthRoles.Patient);
        var doctor = await CreateUserAsync(userManager, AuthRoles.Doctor);
        var token = scope.ServiceProvider.GetRequiredService<JwtTokenService>()
            .CreateToken(patient, AuthRoles.Patient).AccessToken;
        return (patient.Id, doctor.Id, token);
    }

    private static async Task<ApplicationUser> CreateUserAsync(
        UserManager<ApplicationUser> userManager,
        string role)
    {
        var email = $"{role.ToLowerInvariant()}-{Guid.NewGuid():N}@example.test";
        var user = new ApplicationUser { UserName = email, Email = email, EmailConfirmed = true };
        var createResult = await userManager.CreateAsync(user, "Valid-Passw0rd-123!");
        Assert.True(createResult.Succeeded);
        var roleResult = await userManager.AddToRoleAsync(user, role);
        Assert.True(roleResult.Succeeded);
        return user;
    }

    private static async Task CreateSchemaAsync(string connectionString, string schema)
    {
        var adminConnectionString = new NpgsqlConnectionStringBuilder(connectionString)
        {
            Pooling = false,
            SearchPath = "public"
        }.ConnectionString;
        await using var connection = new NpgsqlConnection(adminConnectionString);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"CREATE SCHEMA \"{schema}\"";
        await command.ExecuteNonQueryAsync();
    }

    private static async Task DropSchemaAsync(string connectionString, string schema)
    {
        var adminConnectionString = new NpgsqlConnectionStringBuilder(connectionString)
        {
            Pooling = false,
            SearchPath = "public"
        }.ConnectionString;
        await using var connection = new NpgsqlConnection(adminConnectionString);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"DROP SCHEMA IF EXISTS \"{schema}\" CASCADE";
        await command.ExecuteNonQueryAsync();
    }

    private sealed class PostgresTestApplicationFactory(string connectionString) : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:Default", connectionString);
            builder.UseSetting("Jwt:Key", TestSigningKey);
            builder.UseSetting("Jwt:Issuer", "ClinicBooking.Tests");
            builder.UseSetting("Jwt:Audience", "ClinicBooking.Tests");
            builder.UseSetting("Database:MigrateOnStartup", "true");
            builder.UseSetting("Seed:Enabled", "false");
        }
    }
}

public sealed class PostgresFactAttribute : FactAttribute
{
    public PostgresFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(
                Environment.GetEnvironmentVariable("CLINICBOOKING_TEST_POSTGRES")))
        {
            Skip = "Set CLINICBOOKING_TEST_POSTGRES to a disposable PostgreSQL database to run this integration test.";
        }
    }
}
