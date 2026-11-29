using Hopon.Api.DTOs.Admin;
using Hopon.Api.Services.Interfaces;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Hopon.Api.Pages.Admin.Passengers;

public class IndexModel(IAdminPassengerService passengers) : PageModel
{
    public List<AdminPassengerRow> Passengers { get; private set; } = new();

    public async Task OnGetAsync() => Passengers = await passengers.ListAsync();
}
