package eventix

import "testing"

func TestFirstEventTicket(t *testing.T) {
	if tickets.TotalSupply() != 1 || ticketID("1") != "event_1_ticket_1" || OwnerOf("1") != address("DEMO_SAMPLE_OWNER") {
		t.Fatal("expected the sample owner to hold the first event's sole ticket")
	}
}
