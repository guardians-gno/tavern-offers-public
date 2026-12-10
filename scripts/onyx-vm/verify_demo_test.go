// Loaded into the pinned VM test package using go test -overlay.
// All state changes use disposable in-memory stores and public addresses.
package vm

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	gno "github.com/gnolang/gno/gnovm/pkg/gnolang"
	"github.com/gnolang/gno/gnovm/pkg/packages"
	"github.com/gnolang/gno/gnovm/stdlibs/chain"
	"github.com/gnolang/gno/tm2/pkg/crypto"
	"github.com/gnolang/gno/tm2/pkg/sdk"
	"github.com/gnolang/gno/tm2/pkg/std"
	stypes "github.com/gnolang/gno/tm2/pkg/store/types"
	"github.com/stretchr/testify/require"
)

func TestTavernDemoCandidate(t *testing.T) {
	env := setupTestEnv()
	out := os.Getenv("TAVERN_BUILD")
	var manifest struct {
		Packages     []string
		Wallets      struct{ SampleOwner, Reviewer string }
		Dependencies struct{ Guardians string }
	}
	data, err := os.ReadFile(filepath.Join(out, "manifest.json"))
	require.NoError(t, err)
	require.NoError(t, json.Unmarshal(data, &manifest))
	require.Len(t, manifest.Packages, 4)
	address := func(s string) crypto.Address {
		addr, err := crypto.AddressFromBech32(s)
		require.NoError(t, err)
		return addr
	}
	seller := address(manifest.Wallets.SampleOwner)
	operator := address(manifest.Wallets.Reviewer)
	buyer := address("g1kwrn9m9v748qwdfqqqvhed43xrek6hwuw3slsz")
	oracle := crypto.AddressFromPreimage([]byte("local VM approver"))
	for _, addr := range []crypto.Address{seller, operator, buyer, oracle} {
		env.acck.SetAccount(env.ctx, env.acck.NewAccountWithAddress(env.ctx, addr))
		require.NoError(t, env.bankk.SetCoins(env.ctx, addr, std.MustParseCoins("1000000000ugnot")))
	}
	params := DefaultParams()
	params.CodeSubmissionPolicy = CodeSubmissionPolicyInert
	params.PkgApprovers = []crypto.Address{oracle}
	params.StoragePrice = "100ugnot"
	env.vmk.SetParams(env.ctx, params)
	var gas int64
	var events []sdk.Event
	transaction := func(action func(sdk.Context) error) error {
		cache, write := env.ctx.CacheContext()
		ctx := env.vmk.MakeGnoTransactionStore(cache.WithEventLogger(sdk.NewEventLogger()).WithGasMeter(stypes.NewGasMeter(150000000)))
		if err := action(ctx); err != nil {
			return err
		}
		env.vmk.CommitGnoTransactionStore(ctx)
		write()
		gas = ctx.GasMeter().GasConsumed()
		events = ctx.EventLogger().Events()
		return nil
	}
	balance := func() int64 { return env.bankk.GetCoins(env.ctx, operator).AmountOf("ugnot") }
	measured := map[string]int64{}
	var activate func(string)
	activate = func(path string) {
		if _, ok := measured[path]; ok {
			return
		}
		dir := filepath.Join(out, path)
		switch {
		case strings.HasPrefix(path, "gno.land/p/"):
			dir = filepath.Join("../../../..", "examples", path)
		case path == manifest.Dependencies.Guardians:
			dir = filepath.Join(os.Getenv("TAVERN_ARCHIVE"), path)
		}
		pkg, err := gno.ReadMemPackage(dir, path, gno.MPUserProd)
		require.NoError(t, err)
		imports, err := packages.Imports(pkg, nil)
		require.NoError(t, err)
		for _, dep := range imports.Merge(packages.FileKindPackageSource) {
			if strings.HasPrefix(dep.PkgPath, "gno.land/") {
				activate(dep.PkgPath)
			}
		}
		add := NewMsgAddPackage(operator, path, pkg.Files)
		add.MaxDeposit = std.MustParseCoins("20000000ugnot")
		before := balance()
		require.NoError(t, transaction(func(ctx sdk.Context) error { return env.vmk.AddPackage(ctx, add) }), path)
		require.Equal(t, before, balance(), "inert submission deposit")
		submitGas := gas
		require.NoError(t, transaction(func(ctx sdk.Context) error {
			return env.vmk.EnablePackage(ctx, approvalFor(t, env, ctx, oracle, path))
		}), path)
		debit := before - balance()
		require.Zero(t, debit%100)
		measured[path] = debit / 100
		if strings.Contains(path, "/tavern_v2/") {
			t.Logf("%s: submit handler %d gas, activation handler %d gas, deposit %d ugnot", filepath.Base(path), submitGas, gas, debit)
		}
	}
	for _, path := range manifest.Packages {
		activate(path)
	}
	book := manifest.Packages[3]
	query := func(path, expr string) string {
		s, err := env.vmk.QueryEvalString(env.ctx, path, expr)
		require.NoError(t, err)
		return s
	}
	call := func(who crypto.Address, send std.Coins, path, method string, args ...string) error {
		msg := NewMsgCall(who, send, path, method, args)
		msg.MaxDeposit = std.MustParseCoins("20000000ugnot")
		return transaction(func(ctx sdk.Context) error { _, err := env.vmk.Call(ctx, msg); return err })
	}
	escrow := query(book, "Address().String()")
	for _, path := range manifest.Packages[1:3] {
		key := filepath.Base(path)
		require.Equal(t, seller.String(), query(path, `OwnerOf("1").String()`))
		require.ErrorContains(t, call(buyer, nil, book, "ApplyCollection", key, path, "1"), "sample token owner required")
		require.NoError(t, call(seller, nil, book, "ApplyCollection", key, path, "1"))
		require.ErrorContains(t, call(seller, nil, book, "ApproveRevision", path, "1"), "operator wallet required")
		require.NoError(t, call(operator, nil, book, "RejectCollection", path, "1", "Clarify sample provenance"))
		require.ErrorContains(t, call(seller, nil, book, "Prepare", key, "1"), "collection application required")
		require.NoError(t, call(seller, nil, book, "ResubmitCollection", path, "1", key, "1", "Confirmed demo issuance"))
		require.NoError(t, call(operator, nil, book, "ApproveRevision", path, "2"))
		require.NoError(t, call(seller, nil, book, "Prepare", key, "1"))
		require.NoError(t, call(seller, nil, path, "TransferFrom", seller.String(), escrow, "1"))
		require.NoError(t, call(seller, nil, book, "List", key, "1", "15000"))
		require.NoError(t, call(buyer, std.MustParseCoins("10000ugnot"), book, "Bid", key, "1", "10000", "0"))
		fields := strings.Split(query(book, `Snapshot("`+key+`","1")`), "|")
		require.Len(t, fields, 10)
		require.NoError(t, call(seller, nil, book, "Accept", key, "1", fields[6], "10000"))
		require.Equal(t, buyer.String(), query(path, `OwnerOf("1").String()`))
		var sales []map[string]string
		for _, e := range events {
			if sale, ok := e.(chain.Event); ok && sale.PkgPath == book && sale.Type == "Sale" {
				attrs := map[string]string{}
				for _, attr := range sale.Attributes {
					attrs[attr.Key] = attr.Value
				}
				sales = append(sales, attrs)
			}
		}
		require.Equal(t, []map[string]string{{"collection": key, "token": "1", "seller": seller.String(),
			"buyer": buyer.String(), "gross": "10000", "royalty": "0"}}, sales)
		t.Logf("%s #1: revision 2 approved, sale 10000 ugnot, buyer ownership verified", key)
	}
	result := map[string]int64{}
	for _, path := range manifest.Packages {
		result[filepath.Base(path)] = measured[path]
		t.Logf("%s activation: %d bytes", filepath.Base(path), measured[path])
	}
	data, err = json.MarshalIndent(result, "", "  ")
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(filepath.Join(out, "activation-bytes.json"), append(data, '\n'), 0600))
}
