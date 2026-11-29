namespace Hopon.Api.Services;

public enum LocationOutcome { Recorded, Throttled, Rejected, Implausible }
public record LocationRecordResult(LocationOutcome Outcome, string? Error = null);
