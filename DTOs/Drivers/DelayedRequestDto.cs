namespace Hopon.Api.DTOs.Drivers
{
    public class DelayedRequestDto
    {
        public int? HoldMinutes { get; set; }
        public string? Reason { get; set; }
    }
}
