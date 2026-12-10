package tavern_offers

import (
	"chain"
	"testing"

	"gno.land/p/nt/uassert/v0"
)

func TestExactBidPayment(cur realm, t *testing.T) {
	for _, invalid := range []chain.Coins{
		{}, chain.NewCoins(chain.NewCoin("ugnot", 9)), chain.NewCoins(chain.NewCoin("ugnot", 11)),
		chain.NewCoins(chain.NewCoin("other", 10)),
		chain.NewCoins(chain.NewCoin("ugnot", 10), chain.NewCoin("other", 1)),
	} {
		testing.SetOriginSend(invalid)
		uassert.PanicsWithMessage(t, cur, "exact GNOT payment required", func() { paid(10) })
	}
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin("ugnot", maxAmount)))
	paid(maxAmount)
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin("ugnot", maxAmount+1)))
	uassert.PanicsWithMessage(t, cur, "exact GNOT payment required", func() { paid(maxAmount+1) })
}
