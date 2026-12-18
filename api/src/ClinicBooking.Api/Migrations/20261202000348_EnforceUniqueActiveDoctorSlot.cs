using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClinicBooking.Api.Migrations
{
    /// <inheritdoc />
    public partial class EnforceUniqueActiveDoctorSlot : Migration
    {
        private static readonly string[] ActiveDoctorSlotColumns = ["DoctorId", "ScheduledAt"];

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "UX_Appointments_DoctorId_ScheduledAt_Active",
                table: "Appointments",
                columns: ActiveDoctorSlotColumns,
                unique: true,
                filter: "\"Status\" <> 'Cancelled'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "UX_Appointments_DoctorId_ScheduledAt_Active",
                table: "Appointments");
        }
    }
}
