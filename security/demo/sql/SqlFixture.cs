// Bibliothèque de scan uniquement : ni serveur, ni endpoint, ni exécution SQL.
using System.Data.Common;
using Microsoft.AspNetCore.Http;

namespace ClinicBooking.SecurityFixtures;

public static class SqlFixture
{
    public static string Vulnerable(HttpRequest request, DbConnection database)
    {
        var patient = request.Query["patient"].ToString();
        using var command = database.CreateCommand();
        command.CommandText = "SELECT * FROM Appointments WHERE PatientId = '" + patient + "'";
        return command.CommandText;
    }

    public static string Corrected(HttpRequest request, DbConnection database)
    {
        using var command = database.CreateCommand();
        command.CommandText = "SELECT * FROM Appointments WHERE PatientId = @patient";
        var parameter = command.CreateParameter();
        parameter.ParameterName = "@patient";
        parameter.Value = request.Query["patient"].ToString();
        command.Parameters.Add(parameter);
        return command.CommandText;
    }
}
