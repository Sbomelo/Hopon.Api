# Field-test Hopon from a phone in a car

Use a consenting passenger, a separate test trip and two browser sessions. The person handling the driver phone should be a passenger in the car. Make any driver-operated changes while parked.

## Set up before departure

1. Use a private Development host with its own SQL Server test database, JWT key and staff login. Route a phone-trusted HTTPS address through your private network to Hopon on port 5101. Check that the phone can open `/Staff/Login` at that address **on mobile data** before leaving. Run the backend and passenger view on the observer's computer so the existing Vite proxy can reach localhost:5101.
2. In the backend terminal, with `ConnectionStrings__HoponDb` set to the test database, run the following. These settings apply to this PowerShell session.

   ```powershell
   $env:ASPNETCORE_ENVIRONMENT = 'Development'
   $env:Sms__Provider = 'Logging'
   $env:Notifications__SmsEnabled = 'false'
   $env:Otp__ExposeCodeInResponse = 'true'
   $env:Demo__SeedOnStartup = 'false'
   dotnet ef database update
   dotnet run --launch-profile http
   ```

3. In Admin, use **Passengers → Add passenger**. Enter the tester's full name and own South African mobile number. Check that the directory shows the number with `+27`, **Active** set to **Yes** and a ticket count of zero.
4. Use **Stops** and **Routes** to set up at least two real roadside points in travel order. In **Buses** and **Drivers**, create or select the test vehicle and driver. In **Trips**, create a trip for today's drive using South African times and assign that vehicle and driver. Open its details, select the new passenger under **Issue Ticket**, choose their destination and issue the ticket. The passenger directory should now show one ticket.
5. In a terminal in `frontend`, run `npm ci` and `npm run dev`. On the observer's computer open `http://localhost:5173`, request a code for the ticketed number and enter the six-digit Development code shown on screen. Open **My trips → Track on map** for the test trip. Keep this Development login private.

## Check during the drive

1. While parked, open `/Driver/Trip` on the phone at the private HTTPS address. Sign in as the assigned driver, open the test trip and press **Start Trip**. Allow precise location, then enable **Share automatically every 10 seconds**. Wait for a successful post. The observer should see the marker at the vehicle and see it move as the vehicle moves.
2. Keep the driver page visible. Check whether the display stays awake beyond its normal idle timeout. If Hopon shows “Keep this screen on and this page open while sharing.”, keep the display awake manually.
3. Switch tabs or lock the phone for over a minute. Return to the driver page. If no fix reached Hopon for 60 seconds, expect a warning until a fix is recorded. With the page still loaded, sharing should stay enabled and the next fresh fix should reach the observer. A browser that discarded the page requires opening the trip and enabling sharing again.
4. While parked, tap **Stop sharing**. Check that the sharing indicator disappears and the observer receives no newer position. Complete the test trip. Record the handset, browser, times of the last fix before and first fix after backgrounding, and any warning in the test notes. Omit passenger numbers and OTPs.
