package tavern_stamps

import (
	"chain"
	"strconv"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

func TestPilotSupplyAndFreeClaim(cur realm, t *testing.T) {
	owner := testutils.TestAddress("stamp-owner")
	testing.SetRealm(testing.NewUserRealm(owner))
	testing.SetOriginCaller(owner)
	testing.SetOriginSend(chain.Coins{})
	for i := int64(1); i <= maxSupply; i++ {
		id := Claim(cross(cur))
		if id != strconv.FormatInt(i, 10) || OwnerOf(id) != owner {
			t.Fatalf("incorrect claim at supply %d", i)
		}
	}
	uassert.PanicsWithMessage(t, cur, "pilot supply exhausted", func() { nextClaimID(token.TotalSupply()) })
}
