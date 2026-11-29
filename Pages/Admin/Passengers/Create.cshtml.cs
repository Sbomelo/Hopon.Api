using Hopon.Api.DTOs.Admin;
using Hopon.Api.Services.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Hopon.Api.Pages.Admin.Passengers;

public class CreateModel(IAdminPassengerService passengers) : PageModel
{
    [BindProperty] public CreatePassengerInput Input { get; set; } = new();

    public async Task<IActionResult> OnPostAsync()
    {
        if (!ModelState.IsValid) return Page();
        var result = await passengers.CreateAsync(Input);
        if (result.Success) return RedirectToPage("./Index");
        ModelState.AddModelError("Input.PhoneNumber", result.Error!);
        return Page();
    }
}
