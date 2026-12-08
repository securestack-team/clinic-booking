using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using ClinicBooking.Api.Appointments;
using ClinicBooking.Api.Auth;
using ClinicBooking.Api.Data;
using ClinicBooking.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace ClinicBooking.Api.Tests;

public sealed class AppointmentEndpointsTests
{
    private const string TestSigningKey = "test-only-signing-key-that-is-at-least-32-bytes";

    [Fact]
    public async Task AppointmentEndpoints_RequireAuthentication()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();

        using var listResponse = await client.GetAsync("/api/appointments");
        using var doctorsResponse = await client.GetAsync("/api/doctors");
        using var createResponse = await client.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = "doctor-id",
            scheduledAt = DateTimeOffset.UtcNow.AddDays(1)
        });

        Assert.Equal(HttpStatusCode.Unauthorized, listResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, doctorsResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, createResponse.StatusCode);
    }

    [Fact]
    public async Task AppointmentEndpoints_RejectWrongKeyAndExpiredTokens()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer",
            CreateToken("patient-id", AuthRoles.Patient, "different-signing-key-that-is-at-least-32-bytes", DateTime.UtcNow.AddMinutes(5)));
        using var wrongKeyResponse = await client.GetAsync("/api/appointments");

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer",
            CreateToken("patient-id", AuthRoles.Patient, TestSigningKey, DateTime.UtcNow.AddMinutes(-5)));
        using var expiredResponse = await client.GetAsync("/api/appointments");

        Assert.Equal(HttpStatusCode.Unauthorized, wrongKeyResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, expiredResponse.StatusCode);
    }

    [Fact]
    public async Task Register_CreatesPatientAndReturnsAccessToken()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync("/api/auth/register", new
        {
            email = "new-patient@example.test",
            password = "Valid-Passw0rd-123!"
        });
        var auth = await response.Content.ReadFromJsonAsync<AuthResponse>();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotNull(auth);
        Assert.False(string.IsNullOrWhiteSpace(auth.AccessToken));
        Assert.Equal(AuthRoles.Patient, auth.Role);
        Assert.True(auth.ExpiresAtUtc > DateTime.UtcNow);
    }

    [Fact]
    public async Task Patient_CanCreateAndListOwnAppointment()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();
        var patient = await CreateUserAsync(factory, "patient@example.test", AuthRoles.Patient);
        var doctor = await CreateUserAsync(factory, "doctor@example.test", AuthRoles.Doctor);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", patient.Token);
        var scheduledAt = DateTimeOffset.UtcNow.AddDays(4);

        using var createResponse = await client.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = doctor.User.Id,
            scheduledAt,
            patientId = "some-other-patient"
        });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<AppointmentDto>();
        Assert.NotNull(created);
        Assert.Equal(patient.User.Id, created.PatientId);
        Assert.Equal(doctor.User.Id, created.DoctorId);
        Assert.Equal("Scheduled", created.Status);

        using var listResponse = await client.GetAsync("/api/appointments");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        var appointments = await listResponse.Content.ReadFromJsonAsync<List<AppointmentDto>>();
        Assert.NotNull(appointments);
        Assert.Single(appointments);
        Assert.Equal(created.Id, appointments[0].Id);
    }

    [Fact]
    public async Task Patient_CannotReadOrCancelAnotherPatientsAppointment()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();
        var patientA = await CreateUserAsync(factory, "patient-a@example.test", AuthRoles.Patient);
        var patientB = await CreateUserAsync(factory, "patient-b@example.test", AuthRoles.Patient);
        var doctor = await CreateUserAsync(factory, "doctor@example.test", AuthRoles.Doctor);
        var appointmentId = await CreateAppointmentAsync(factory, patientB.User.Id, doctor.User.Id);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", patientA.Token);

        using var getResponse = await client.GetAsync($"/api/appointments/{appointmentId}");
        using var deleteResponse = await client.DeleteAsync($"/api/appointments/{appointmentId}");
        using var listResponse = await client.GetAsync("/api/appointments");
        var listedAppointments = await listResponse.Content.ReadFromJsonAsync<List<AppointmentDto>>();

        Assert.Equal(HttpStatusCode.NotFound, getResponse.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, deleteResponse.StatusCode);
        Assert.Empty(listedAppointments!);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ClinicBookingDbContext>();
        var appointment = await db.Appointments.SingleAsync(item => item.Id == appointmentId);
        Assert.Equal(AppointmentStatus.Scheduled, appointment.Status);
    }

    [Fact]
    public async Task Patient_CanReadAndCancelOwnAppointment()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();
        var patient = await CreateUserAsync(factory, "patient@example.test", AuthRoles.Patient);
        var doctor = await CreateUserAsync(factory, "doctor@example.test", AuthRoles.Doctor);
        var appointmentId = await CreateAppointmentAsync(factory, patient.User.Id, doctor.User.Id);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", patient.Token);

        using var getResponse = await client.GetAsync($"/api/appointments/{appointmentId}");
        var appointment = await getResponse.Content.ReadFromJsonAsync<AppointmentDto>();
        using var deleteResponse = await client.DeleteAsync($"/api/appointments/{appointmentId}");

        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);
        Assert.NotNull(appointment);
        Assert.Equal(appointmentId, appointment.Id);
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ClinicBookingDbContext>();
        var cancelled = await db.Appointments.SingleAsync(item => item.Id == appointmentId);
        Assert.Equal(AppointmentStatus.Cancelled, cancelled.Status);
    }

    [Fact]
    public async Task Doctor_CanOnlyListAndCancelTheirAppointments()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();
        var patient = await CreateUserAsync(factory, "patient@example.test", AuthRoles.Patient);
        var doctorA = await CreateUserAsync(factory, "doctor-a@example.test", AuthRoles.Doctor);
        var doctorB = await CreateUserAsync(factory, "doctor-b@example.test", AuthRoles.Doctor);
        var ownId = await CreateAppointmentAsync(factory, patient.User.Id, doctorA.User.Id);
        var otherId = await CreateAppointmentAsync(factory, patient.User.Id, doctorB.User.Id);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", doctorA.Token);

        using var listResponse = await client.GetAsync("/api/appointments");
        var appointments = await listResponse.Content.ReadFromJsonAsync<List<AppointmentDto>>();
        using var otherGetResponse = await client.GetAsync($"/api/appointments/{otherId}");
        using var otherDeleteResponse = await client.DeleteAsync($"/api/appointments/{otherId}");
        using var ownDeleteResponse = await client.DeleteAsync($"/api/appointments/{ownId}");

        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        Assert.NotNull(appointments);
        Assert.Single(appointments);
        Assert.Equal(ownId, appointments[0].Id);
        Assert.Equal(HttpStatusCode.NotFound, otherGetResponse.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, otherDeleteResponse.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, ownDeleteResponse.StatusCode);
    }

    [Fact]
    public async Task Admin_CanListAppointmentsAcrossPatientsAndDoctors()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();
        var patientA = await CreateUserAsync(factory, "patient-a@example.test", AuthRoles.Patient);
        var patientB = await CreateUserAsync(factory, "patient-b@example.test", AuthRoles.Patient);
        var doctor = await CreateUserAsync(factory, "doctor@example.test", AuthRoles.Doctor);
        var firstId = await CreateAppointmentAsync(factory, patientA.User.Id, doctor.User.Id);
        var secondId = await CreateAppointmentAsync(factory, patientB.User.Id, doctor.User.Id);
        var admin = await CreateUserAsync(factory, "admin@example.test", AuthRoles.Admin);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", admin.Token);

        using var listResponse = await client.GetAsync("/api/appointments");
        var appointments = await listResponse.Content.ReadFromJsonAsync<List<AppointmentDto>>();

        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        Assert.NotNull(appointments);
        Assert.Equal(2, appointments.Count);
        Assert.Contains(appointments, appointment => appointment.Id == firstId);
        Assert.Contains(appointments, appointment => appointment.Id == secondId);
    }

    [Fact]
    public async Task Doctor_CannotCreateAppointment()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();
        var doctor = await CreateUserAsync(factory, "doctor@example.test", AuthRoles.Doctor);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", doctor.Token);

        using var response = await client.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = doctor.User.Id,
            scheduledAt = DateTimeOffset.UtcNow.AddDays(1)
        });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task CreateAppointment_RejectsInvalidDoctorPastDateAndOccupiedSlot()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();
        var patient = await CreateUserAsync(factory, "patient@example.test", AuthRoles.Patient);
        var doctor = await CreateUserAsync(factory, "doctor@example.test", AuthRoles.Doctor);
        var other = await CreateUserAsync(factory, "other@example.test", AuthRoles.Patient);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", patient.Token);

        using var invalidDoctorResponse = await client.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = other.User.Id,
            scheduledAt = DateTimeOffset.UtcNow.AddDays(3)
        });
        using var pastDateResponse = await client.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = doctor.User.Id,
            scheduledAt = DateTimeOffset.UtcNow.AddDays(-1)
        });
        var slot = DateTimeOffset.UtcNow.AddDays(5);
        using var firstResponse = await client.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = doctor.User.Id,
            scheduledAt = slot
        });
        var firstAppointment = await firstResponse.Content.ReadFromJsonAsync<AppointmentDto>();
        Assert.NotNull(firstAppointment);
        using var conflictResponse = await client.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = doctor.User.Id,
            scheduledAt = slot
        });
        using var cancelResponse = await client.DeleteAsync($"/api/appointments/{firstAppointment.Id}");
        using var rebookResponse = await client.PostAsJsonAsync("/api/appointments", new
        {
            doctorId = doctor.User.Id,
            scheduledAt = slot
        });

        Assert.Equal(HttpStatusCode.BadRequest, invalidDoctorResponse.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, pastDateResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Created, firstResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, conflictResponse.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, cancelResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Created, rebookResponse.StatusCode);
    }

    [Fact]
    public async Task DoctorList_OnlyReturnsDoctorIdsAndEmails()
    {
        using var factory = new TestApplicationFactory();
        using var client = factory.CreateClient();
        var patient = await CreateUserAsync(factory, "patient@example.test", AuthRoles.Patient);
        var doctor = await CreateUserAsync(factory, "doctor@example.test", AuthRoles.Doctor);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", patient.Token);

        using var response = await client.GetAsync("/api/doctors");
        var json = await response.Content.ReadAsStringAsync();
        using var document = JsonDocument.Parse(json);
        var doctorProperties = document.RootElement[0]
            .EnumerateObject()
            .Select(property => property.Name)
            .OrderBy(name => name, StringComparer.Ordinal)
            .ToArray();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains(doctor.User.Id, json, StringComparison.Ordinal);
        Assert.Contains(doctor.User.Email!, json, StringComparison.Ordinal);
        Assert.Equal(new[] { "email", "id" }, doctorProperties);
    }

    [Fact]
    public async Task Login_ReturnsTooManyRequestsAfterConfiguredLimit()
    {
        using var factory = new TestApplicationFactory(authPermitLimit: 5);
        using var client = factory.CreateClient();
        var request = new { email = "missing@example.test", password = "invalid-password" };
        var responses = new List<HttpResponseMessage>();

        try
        {
            for (var attempt = 0; attempt < 6; attempt++)
            {
                responses.Add(await client.PostAsJsonAsync("/api/auth/login", request));
            }

            Assert.All(responses.Take(5), response => Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode));
            Assert.Equal(HttpStatusCode.TooManyRequests, responses[5].StatusCode);
        }
        finally
        {
            foreach (var response in responses)
            {
                response.Dispose();
            }
        }
    }

    [Fact]
    public async Task Register_ReturnsTooManyRequestsAfterConfiguredLimit()
    {
        using var factory = new TestApplicationFactory(authPermitLimit: 2);
        using var client = factory.CreateClient();
        var request = new { email = "", password = "" };

        using var first = await client.PostAsJsonAsync("/api/auth/register", request);
        using var second = await client.PostAsJsonAsync("/api/auth/register", request);
        using var third = await client.PostAsJsonAsync("/api/auth/register", request);

        Assert.Equal(HttpStatusCode.BadRequest, first.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, second.StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, third.StatusCode);
    }

    private static async Task<(ApplicationUser User, string Token)> CreateUserAsync(
        TestApplicationFactory factory,
        string email,
        string role)
    {
        using var scope = factory.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        if (!await roleManager.RoleExistsAsync(role))
        {
            var createRoleResult = await roleManager.CreateAsync(new IdentityRole(role));
            Assert.True(createRoleResult.Succeeded);
        }

        var user = new ApplicationUser { UserName = email, Email = email, EmailConfirmed = true };
        var createUserResult = await userManager.CreateAsync(user, "Valid-Passw0rd-123!");
        Assert.True(createUserResult.Succeeded);
        var addRoleResult = await userManager.AddToRoleAsync(user, role);
        Assert.True(addRoleResult.Succeeded);
        var token = scope.ServiceProvider.GetRequiredService<JwtTokenService>().CreateToken(user, role).AccessToken;
        return (user, token);
    }

    private static async Task<Guid> CreateAppointmentAsync(TestApplicationFactory factory, string patientId, string doctorId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ClinicBookingDbContext>();
        var appointment = new Appointment
        {
            Id = Guid.NewGuid(),
            PatientId = patientId,
            DoctorId = doctorId,
            ScheduledAt = DateTimeOffset.UtcNow.AddDays(3),
            Status = AppointmentStatus.Scheduled
        };
        db.Appointments.Add(appointment);
        await db.SaveChangesAsync();
        return appointment.Id;
    }

    private static string CreateToken(string userId, string role, string signingKey, DateTime expiresAtUtc)
    {
        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: "ClinicBooking.Tests",
            audience: "ClinicBooking.Tests",
            claims:
            [
                new Claim(JwtRegisteredClaimNames.Sub, userId),
                new Claim(ClaimTypes.NameIdentifier, userId),
                new Claim(ClaimTypes.Role, role)
            ],
            expires: expiresAtUtc,
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
