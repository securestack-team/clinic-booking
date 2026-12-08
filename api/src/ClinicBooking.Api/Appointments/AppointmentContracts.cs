using ClinicBooking.Api.Models;

namespace ClinicBooking.Api.Appointments;

public sealed record AppointmentDto(
    Guid Id,
    string PatientId,
    string DoctorId,
    DateTimeOffset ScheduledAt,
    string Status);

public sealed record CreateAppointmentRequest(string DoctorId, DateTimeOffset ScheduledAt);

public sealed record DoctorDto(string Id, string Email);

internal static class AppointmentMappings
{
    public static AppointmentDto ToDto(this Appointment appointment) => new(
        appointment.Id,
        appointment.PatientId,
        appointment.DoctorId,
        appointment.ScheduledAt,
        appointment.Status.ToString());
}
