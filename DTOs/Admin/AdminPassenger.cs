using System.ComponentModel.DataAnnotations;

namespace Hopon.Api.DTOs.Admin;

public record AdminPassengerRow(string FullName, string PhoneNumber, bool IsActive, int TicketCount);

public class CreatePassengerInput
{
    [Display(Name = "Full name"), Required, StringLength(100)]
    public string FullName { get; set; } = string.Empty;

    [Display(Name = "South African mobile number"), Required, StringLength(32)]
    public string PhoneNumber { get; set; } = string.Empty;
}
