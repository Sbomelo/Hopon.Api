using Hopon.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Hopon.Api.Data;

public class HoponDbContext : DbContext
{
    public HoponDbContext(DbContextOptions<HoponDbContext> options) : base(options) { }

    public DbSet<AccessAuditLog> AccessAuditLogs { get; set; } = null!;
    public DbSet<User> Users { get; set; } = null!;
    public DbSet<EmergencyContact> EmergencyContacts { get; set; } = null!;
    public DbSet<Driver> Drivers { get; set; } = null!;
    public DbSet<AdminUser> AdminUsers { get; set; } = null!;
    public DbSet<Bus> Buses { get; set; } = null!;
    public DbSet<Stop> Stops { get; set; } = null!;
    public DbSet<BusRoute> BusRoutes { get; set; } = null!;
    public DbSet<RouteStop> RouteStops { get; set; } = null!;
    public DbSet<Trip> Trips { get; set; } = null!;
    public DbSet<TripStop> TripStops { get; set; } = null!;
    public DbSet<Ticket> Tickets { get; set; } = null!;
    public DbSet<LocationUpdate> LocationUpdates { get; set; } = null!;
    public DbSet<BoardingLog> BoardingLogs { get; set; } = null!;
    public DbSet<NotificationLog> NotificationLogs { get; set; } = null!;
    public DbSet<OtpRequest> OtpRequests { get; set; } = null!;

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // EF handles nulls without passing them through the converter.
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<DateTime?>().HaveConversion<UtcDateTimeConverter>();
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AccessAuditLog>().HasIndex(x => new { x.UserId, x.CreatedAt });
        //User
        modelBuilder.Entity<User>()
                .HasIndex(u => u.PhoneNumber)
                .IsUnique();
        modelBuilder.Entity<User>().Property(u => u.PhoneNumber).IsConcurrencyToken();
        

        //Emergency Contact
        modelBuilder.Entity<EmergencyContact>()
                .HasIndex(ec =>  ec.UserId)
                .IsUnique();

        modelBuilder.Entity<EmergencyContact>()
                .HasOne(ec => ec.User)
                .WithOne(u => u.EmergencyContact)
                .HasForeignKey<EmergencyContact>(ec => ec.UserId)
                .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<AdminUser>(entity =>
        {
            entity.HasIndex(a => a.Username).IsUnique();
            entity.Property(a => a.Username).HasMaxLength(100).IsRequired();
            entity.Property(a => a.PasswordHash).HasMaxLength(255).IsRequired();
        });

        //Driver
        modelBuilder.Entity<Driver>(entity =>
        {
            entity.HasIndex(d => d.Username).IsUnique();
            entity.Property(d => d.Username).HasMaxLength(100).IsRequired();
            entity.Property(d => d.PasswordHash).HasMaxLength(255).IsRequired();
        });


        modelBuilder.Entity<Bus>().HasIndex(b => b.RegistrationNumber).IsUnique()
                .HasFilter("[RegistrationNumber] <> ''");

        //Route Stop
        modelBuilder.Entity<RouteStop>()
                .HasOne( rs => rs.BusRoute)
                .WithMany( r => r.RouteStops)
                .HasForeignKey( rs => rs.BusRouteId)
                .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<RouteStop>()
                .HasOne(rs => rs.Stop)
                .WithMany(s => s.RouteStops)
                .HasForeignKey(rs => rs.StopId)
                .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<RouteStop>()
                .HasIndex(rs => new {rs.BusRouteId, rs.SequenceOrder})
                .IsUnique();


        //Trip
        modelBuilder.Entity<Trip>()
                .HasOne(t => t.BusRoute)
                .WithMany(r => r.Trips)
                .HasForeignKey(t => t.BusRouteId)
                .OnDelete(DeleteBehavior.Restrict);
        
        modelBuilder.Entity<Trip>()
                .HasOne(t => t.Bus)
                .WithMany(b => b.Trips)
                .HasForeignKey(t => t.BusId)
                .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Trip>()
                .HasOne( t => t.Driver)
                .WithMany(d => d.Trips)
                .HasForeignKey(t => t.DriverId)
                .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<Trip>()
                .HasIndex(t => t.Status);
                

        //TripStop
        modelBuilder.Entity<TripStop>()
                .HasOne(ts => ts.Trip)
                .WithMany(t => t.TripStops)
                .HasForeignKey( ts => ts.TripId)
                .OnDelete(DeleteBehavior.Cascade);
                
        modelBuilder.Entity<TripStop>()
                .HasOne(ts => ts.Stop)
                .WithMany(s => s.TripStops)
                .HasForeignKey(ts => ts.StopId)
                .OnDelete(DeleteBehavior.Restrict);
        
        modelBuilder.Entity<TripStop>()
                .HasIndex(ts => new { ts.TripId, ts.SequenceOrder})
                .IsUnique();


        //Ticket
        modelBuilder.Entity<Ticket>()
                .HasIndex(tk => tk.TicketReference)
                .IsUnique();

        modelBuilder.Entity<Ticket>()
                .HasOne( tk => tk.User)
                .WithMany(u => u.Tickets)
                .HasForeignKey( tk => tk.UserId)
                .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Ticket>()
                .HasOne(tk => tk.Trip)
                .WithMany(t => t.Tickets)
                .HasForeignKey(tk => tk.TripId)
                .OnDelete(DeleteBehavior.Restrict);

        //A User can only hold one ticket per trip
        modelBuilder.Entity<Ticket>()
                .HasOne(tk => tk.OriginTripStop)
                .WithMany()
                .HasForeignKey(tk => tk.OriginTripStopId)
                .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Ticket>()
                .HasOne(tk => tk.DestinationTripStop)
                .WithMany()
                .HasForeignKey(tk => tk.DestinationTripStopId)
                .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Ticket>()
                .HasIndex(tk => new {tk.UserId, tk.TripId})
                .IsUnique();

        

        //Location Update
        modelBuilder.Entity<LocationUpdate>()
                .HasOne(lu => lu.Trip)
                .WithMany(t => t.LocationUpdates)
                .HasForeignKey( lu => lu.TripId)
                .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<LocationUpdate>()
                .HasIndex( lu => new { lu.TripId, lu.RecordedAt});


        //Boarding Log
        modelBuilder.Entity<BoardingLog>()
                .HasOne(bl => bl.Ticket)
                .WithMany(tk => tk.BoardingLogs)
                .HasForeignKey(bl => bl.TicketId)
                .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<BoardingLog>()
                .HasOne(bl => bl.Stop)
                .WithMany()
                .HasForeignKey(bl => bl.StopId)
                .OnDelete(DeleteBehavior.Restrict);

        
        // --- NotificationLog ---
        modelBuilder.Entity<NotificationLog>()
                .HasOne(nl => nl.User)
                .WithMany(u => u.NotificationLogs)
                .HasForeignKey(nl => nl.UserId)
                .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<NotificationLog>()
                .HasOne(nl => nl.Trip)
                .WithMany()
                .HasForeignKey(nl => nl.TripId)
                .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<NotificationLog>()
                .HasIndex(nl => new { nl.UserId, nl.SentAt });

        // Only reminders/arrival are once per trip. Delay notifications can repeat.
        modelBuilder.Entity<NotificationLog>()
                .HasIndex(nl => new { nl.UserId, nl.TripId, nl.Type, nl.Channel })
                .IsUnique()
                .HasFilter("[TripId] IS NOT NULL AND [Type] IN (0, 1, 2, 3, 4)");

        // Emergency alerts claim one attempt across every channel and delivery status.
        modelBuilder.Entity<NotificationLog>()
                .HasIndex(nl => new { nl.UserId, nl.TripId, nl.Type })
                .IsUnique()
                .HasFilter("[TripId] IS NOT NULL AND [Type] = 6");

        
        //OtpRequest
        modelBuilder.Entity<OtpRequest>(entity =>
        {
                entity.HasIndex(o => new {o.PhoneNumber, o.CreatedAt});
                entity.HasIndex(o => new { o.PhoneChangeUserId, o.CreatedAt });
                entity.Property(o => o.IsUsed).IsConcurrencyToken();
                entity.Property(o => o.AttemptCount).IsConcurrencyToken();
                entity.Property(o => o.PhoneNumber).HasMaxLength(20).IsRequired();
                entity.Property( o => o.OtpCodeHash).HasMaxLength(255).IsRequired();
        });


        //Seeding initial data
        modelBuilder.Entity<User>().HasData(
            new User {
                Id = 1, 
                FullName = "Legacy Demo Passenger 1", 
                PhoneNumber = "+27000000001",
                CreatedAt = new DateTime(2026, 8, 4, 13, 1, 46, 336, DateTimeKind.Utc).AddTicks(9378),
                IsActive = true
                },

            new User {
                Id = 2,
                FullName = "Legacy Demo Passenger 2",
                PhoneNumber = "+27000000002",
                CreatedAt = new DateTime(2026, 8, 4, 13, 1, 46, 336, DateTimeKind.Utc).AddTicks(9382),
                IsActive = true
            },

            new User
            {
                Id = 3,
                FullName = "Legacy Demo Passenger 3",
                PhoneNumber = "+27000000003",
                CreatedAt = new DateTime(2026, 8, 4, 13, 1, 46, 336, DateTimeKind.Utc).AddTicks(9384),
                IsActive = true
            }

            );

        //Seed demo driver
        modelBuilder.Entity<Driver>().HasData(
            new Driver
            {
                Id = 2,
                FullName = "Legacy Demo Driver",
                PhoneNumber = "+27000000004",
                Username = "driver1",
                PasswordHash = "$2b$12$5kelJlXhE8UnpzE.5kdkzOIzeXCJMuK19Q/1r18xmjQ7ElE0I.Jni",
                IsActive = true,
                CreatedAt = new DateTime(2026, 7, 29, 0, 0, 0, DateTimeKind.Utc)
            }
        );


    }
}
