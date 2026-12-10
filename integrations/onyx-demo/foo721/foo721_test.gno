package foo721

import "testing"

func TestSingleDemoToken(t *testing.T) {
	if token.TotalSupply() != 1 || OwnerOf("1") != address("DEMO_SAMPLE_OWNER") {
		t.Fatal("expected the sample owner to hold the sole Foo NFT")
	}
}
