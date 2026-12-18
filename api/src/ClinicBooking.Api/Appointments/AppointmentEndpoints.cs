using System.Security.Claims;
using ClinicBooking.Api.Auth;
using ClinicBooking.Api.Data;
using ClinicBooking.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClinicBooking.Api.Appointments;

public static class AppointmentEndpoints
{
    private const int DefaultAppointmentPageSize = 50;
    private const int MaximumAppointmentPageSize = 100;
    private const int MaximumAppointmentOffset = 10_000;

    public static IEndpointRouteBuilder MapAppointmentEndpoints(this IEndpointRouteBuilder app)
    {
        var appointments = app.MapGroup("/api/appointments")
            .RequireAuthorization()
            .RequireRateLimiting("appointments")
            .WithTags("Appointments");

        appointments.MapGet("", ListAppointments)
            .WithName("ListAppointments");
        appointments.MapGet("/{id:guid}", GetAppointment)
            .WithName("GetAppointment");
        appointments.MapPost("", CreateAppointment)
            .RequireAuthorization(policy => policy.RequireRole(AuthRoles.Patient))
            .WithName("CreateAppointment");
        appointments.MapDelete("/{id:guid}", CancelAppointment)
            .WithName("CancelAppointment");

        app.MapGet("/api/doctors", ListDoctors)
            .RequireAuthorization()
            .WithName("ListDoctors")
            .WithTags("Doctors");

        return app;
    }

    private static async Task<IResult> ListAppointments(
        ClaimsPrincipal user,
        ClinicBookingDbContext db,
        CancellationToken cancellationToken,
        int page = 1,
        int pageSize = DefaultAppointmentPageSize)
    {
        var offset = ((long)page - 1) * pageSize;
        if (page < 1 || pageSize < 1 || pageSize > MaximumAppointmentPageSize ||
            offset > MaximumAppointmentOffset)
        {
            return TypedResults.BadRequest(new
            {
                message = $"La pagination doit utiliser une page positive, une taille entre 1 et {MaximumAppointmentPageSize}, et un décalage maximal de {MaximumAppointmentOffset}."
            });
        }

        var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId))
        {
            return TypedResults.Unauthorized();
        }

        var query = db.Appointments.AsNoTracking();
        if (user.IsInRole(AuthRoles.Patient))
        {
            query = query.Where(appointment => appointment.PatientId == userId);
        }
        else if (user.IsInRole(AuthRoles.Doctor))
        {
            query = query.Where(appointment => appointment.DoctorId == userId);
        }
        else if (!user.IsInRole(AuthRoles.Admin))
        {
            return TypedResults.Forbid();
        }

        var appointments = await query
            .OrderBy(appointment => appointment.ScheduledAt)
            .ThenBy(appointment => appointment.Id)
            .Skip((int)offset)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(appointments.Select(appointment => appointment.ToDto()).ToList());
    }

    private static async Task<IResult> GetAppointment(
        Guid id,
        ClaimsPrincipal user,
        ClinicBookingDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId))
        {
            return TypedResults.Unauthorized();
        }

        var query = db.Appointments.AsNoTracking().Where(appointment => appointment.Id == id);
        if (user.IsInRole(AuthRoles.Patient))
        {
            query = query.Where(appointment => appointment.PatientId == userId);
        }
        else if (user.IsInRole(AuthRoles.Doctor))
        {
            query = query.Where(appointment => appointment.DoctorId == userId);
        }
        else if (!user.IsInRole(AuthRoles.Admin))
        {
            return TypedResults.Forbid();
        }

        var appointment = await query.SingleOrDefaultAsync(cancellationToken);
        return appointment is null
            ? TypedResults.NotFound()
            : TypedResults.Ok(appointment.ToDto());
    }

    private static async Task<IResult> CreateAppointment(
        CreateAppointmentRequest request,
        ClaimsPrincipal user,
        UserManager<ApplicationUser> userManager,
        ClinicBookingDbContext db,
        TimeProvider timeProvider,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.DoctorId) || request.ScheduledAt == default ||
            request.ScheduledAt <= timeProvider.GetUtcNow())
        {
            return TypedResults.BadRequest(new { message = "Un médecin et une date future sont requis." });
        }

        var doctor = await userManager.FindByIdAsync(request.DoctorId);
        if (doctor is null || !await userManager.IsInRoleAsync(doctor, AuthRoles.Doctor))
        {
            return TypedResults.BadRequest(new { message = "Le médecin demandé n'existe pas." });
        }

        var scheduledAt = request.ScheduledAt.ToUniversalTime();
        var hasConflict = await db.Appointments.AnyAsync(appointment =>
            appointment.DoctorId == doctor.Id &&
            appointment.ScheduledAt == scheduledAt &&
            appointment.Status != AppointmentStatus.Cancelled,
            cancellationToken);
        if (hasConflict)
        {
            return TypedResults.Conflict(new { message = "Ce créneau est déjà réservé." });
        }

        var patientId = user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(patientId))
        {
            return TypedResults.Unauthorized();
        }

        var appointment = new Appointment
        {
            Id = Guid.NewGuid(),
            PatientId = patientId,
            DoctorId = doctor.Id,
            ScheduledAt = scheduledAt,
            Status = AppointmentStatus.Scheduled
        };

        db.Appointments.Add(appointment);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (IsActiveDoctorSlotViolation(exception))
        {
            return TypedResults.Conflict(new { message = "Ce créneau est déjà réservé." });
        }

        return TypedResults.Created($"/api/appointments/{appointment.Id}", appointment.ToDto());
    }

    private static bool IsActiveDoctorSlotViolation(DbUpdateException exception) =>
        exception.GetBaseException() is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
            ConstraintName: Appointment.ActiveDoctorSlotIndex
        };

    private static async Task<IResult> CancelAppointment(
        Guid id,
        ClaimsPrincipal user,
        ClinicBookingDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId))
        {
            return TypedResults.Unauthorized();
        }

        var query = db.Appointments.Where(appointment => appointment.Id == id);
        if (user.IsInRole(AuthRoles.Patient))
        {
            query = query.Where(appointment => appointment.PatientId == userId);
        }
        else if (user.IsInRole(AuthRoles.Doctor))
        {
            query = query.Where(appointment => appointment.DoctorId == userId);
        }
        else if (!user.IsInRole(AuthRoles.Admin))
        {
            return TypedResults.Forbid();
        }

        var appointment = await query.SingleOrDefaultAsync(cancellationToken);
        if (appointment is null)
        {
            return TypedResults.NotFound();
        }

        appointment.Status = AppointmentStatus.Cancelled;
        await db.SaveChangesAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<IResult> ListDoctors(UserManager<ApplicationUser> userManager)
    {
        var doctors = await userManager.GetUsersInRoleAsync(AuthRoles.Doctor);
        return TypedResults.Ok(doctors
            .Where(doctor => doctor.Email is not null)
            .Select(doctor => new DoctorDto(doctor.Id, doctor.Email!))
            .OrderBy(doctor => doctor.Email));
    }
}
