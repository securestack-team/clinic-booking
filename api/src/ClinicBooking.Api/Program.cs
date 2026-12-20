using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;
using ClinicBooking.Api;
using ClinicBooking.Api.Appointments;
using ClinicBooking.Api.Auth;
using ClinicBooking.Api.Data;
using ClinicBooking.Api.Models;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("Default");
if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "La chaîne de connexion 'ConnectionStrings:Default' est requise.");
}

builder.Services.AddDbContext<ClinicBookingDbContext>(options =>
    options.UseNpgsql(connectionString));
builder.Services.AddIdentityCore<ApplicationUser>(options =>
    {
        options.User.RequireUniqueEmail = true;
        options.Password.RequiredLength = 12;
        options.Password.RequireDigit = true;
        options.Password.RequireUppercase = true;
        options.Password.RequireLowercase = true;
        options.Password.RequireNonAlphanumeric = true;
    })
    .AddRoles<IdentityRole>()
    .AddEntityFrameworkStores<ClinicBookingDbContext>()
    .AddSignInManager();

var jwtOptions = builder.Configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>()
    ?? throw new InvalidOperationException("La configuration JWT est requise.");
if (string.IsNullOrWhiteSpace(jwtOptions.Key) || Encoding.UTF8.GetByteCount(jwtOptions.Key) < 32)
{
    throw new InvalidOperationException("La clé JWT doit contenir au moins 32 octets.");
}
if (string.IsNullOrWhiteSpace(jwtOptions.Issuer) || string.IsNullOrWhiteSpace(jwtOptions.Audience))
{
    throw new InvalidOperationException("L'émetteur et l'audience JWT sont requis.");
}

builder.Services.AddSingleton<IOptions<JwtOptions>>(Options.Create(jwtOptions));
builder.Services.AddSingleton<JwtTokenService>();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.Key)),
            ValidateIssuer = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtOptions.Audience,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30)
        };
    });
builder.Services.AddAuthorization();
builder.Services.AddHealthChecks();
builder.Services.AddProblemDetails();
builder.Services.AddSingleton(TimeProvider.System);

var authPermitLimit = builder.Configuration.GetValue("RateLimiting:Auth:PermitLimit", 5);
var authWindowSeconds = builder.Configuration.GetValue("RateLimiting:Auth:WindowSeconds", 60);
var appointmentPermitLimit = builder.Configuration.GetValue("RateLimiting:Appointments:PermitLimit", 60);
var appointmentWindowSeconds = builder.Configuration.GetValue("RateLimiting:Appointments:WindowSeconds", 60);
if (authPermitLimit <= 0 || authWindowSeconds <= 0 ||
    appointmentPermitLimit <= 0 || appointmentWindowSeconds <= 0)
{
    throw new InvalidOperationException("Les limites de RateLimiting doivent être positives.");
}

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = authPermitLimit,
                Window = TimeSpan.FromSeconds(authWindowSeconds),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
    options.AddPolicy("appointments", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? context.Connection.RemoteIpAddress?.ToString()
                ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = appointmentPermitLimit,
                Window = TimeSpan.FromSeconds(appointmentWindowSeconds),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
});

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:5173"];
builder.Services.AddCors(options => options.AddPolicy("frontend", policy =>
    policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()));

if (builder.Environment.IsDevelopment())
{
    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddSwaggerGen();
}

var app = builder.Build();

// Environnement local (docker-compose) : crée ou met à jour les tables au démarrage.
// Désactivé par défaut : en production, les migrations sont appliquées par la pipeline.
if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
{
    using var scope = app.Services.CreateScope();
    scope.ServiceProvider.GetRequiredService<ClinicBookingDbContext>().Database.Migrate();
}

await DoctorSeeder.SeedDoctorsAsync(app.Services, app.Configuration);

// Empêche le navigateur de deviner le type d'une réponse (constat ZAP 10021).
// Ajouté au démarrage de la réponse : UseExceptionHandler vide les en-têtes avant d'écrire
// l'erreur 500, un en-tête posé avant `next` disparaîtrait des réponses d'erreur.
app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        context.Response.Headers.XContentTypeOptions = "nosniff";
        return Task.CompletedTask;
    });
    await next();
});
app.UseExceptionHandler();
app.UseRouting();
app.UseCors("frontend");
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    app.UseHsts();
}

app.MapHealthChecks("/health");
app.MapGet("/api/ping", () => TypedResults.Ok(new PingResponse("pong")))
    .WithName("Ping")
    .WithSummary("Vérifie que l'API répond.");

app.MapPost("/api/auth/register", async (
    RegisterRequest request,
    UserManager<ApplicationUser> userManager,
    RoleManager<IdentityRole> roleManager,
    JwtTokenService tokenService) =>
{
    if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
    {
        return Results.BadRequest(new { message = "L'adresse e-mail et le mot de passe sont requis." });
    }

    var email = request.Email.Trim().ToLowerInvariant();
    var user = new ApplicationUser { UserName = email, Email = email };
    var result = await userManager.CreateAsync(user, request.Password);
    if (!result.Succeeded)
    {
        return Results.BadRequest(new
        {
            message = "Les données d'inscription sont invalides.",
            errors = result.Errors.Select(error => error.Code)
        });
    }

    const string role = AuthRoles.Patient;
    if (!await roleManager.RoleExistsAsync(role))
    {
        await roleManager.CreateAsync(new IdentityRole(role));
    }

    var roleResult = await userManager.AddToRoleAsync(user, role);
    if (!roleResult.Succeeded)
    {
        await userManager.DeleteAsync(user);
        return Results.Problem("Impossible d'attribuer le rôle utilisateur.");
    }

    return Results.Ok(tokenService.CreateToken(user, role));
})
    .RequireRateLimiting("auth")
    .WithName("Register")
    .WithSummary("Crée un compte patient et retourne un access token.");

app.MapPost("/api/auth/login", async (
    LoginRequest request,
    UserManager<ApplicationUser> userManager,
    JwtTokenService tokenService) =>
{
    if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
    {
        return Results.Unauthorized();
    }

    var user = await userManager.FindByEmailAsync(request.Email.Trim());
    if (user is null || !await userManager.CheckPasswordAsync(user, request.Password))
    {
        return Results.Unauthorized();
    }

    var role = (await userManager.GetRolesAsync(user)).SingleOrDefault();
    if (role is null)
    {
        return Results.Problem("Le compte n'a pas de rôle valide.");
    }

    return Results.Ok(tokenService.CreateToken(user, role));
})
    .RequireRateLimiting("auth")
    .WithName("Login")
    .WithSummary("Authentifie un utilisateur et retourne un access token.");

app.MapAppointmentEndpoints();

app.Run();

// Rend le point d'entrée accessible aux tests d'intégration.
public partial class Program { }
