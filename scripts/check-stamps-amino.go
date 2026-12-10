// Validate the canonical unsigned draft with the pinned Onyx SDK. Historical
// checks can also request a sign-document digest at a specific account sequence.
package main

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"io"
	"log"
	"os"
	"strconv"

	"github.com/gnolang/gno/gno.land/pkg/sdk/vm"
	"github.com/gnolang/gno/tm2/pkg/amino"
	"github.com/gnolang/gno/tm2/pkg/std"
)

func check(chain string, account, sequence uint64) error {
	raw, err := io.ReadAll(os.Stdin)
	if err != nil {
		return err
	}
	var tx std.Tx
	if err := amino.UnmarshalJSON(raw, &tx); err != nil {
		return err
	}
	if !bytes.Equal(bytes.TrimSpace(raw), amino.MustMarshalJSON(tx)) {
		return fmt.Errorf("noncanonical transaction encoding")
	}
	if len(tx.Msgs) != 1 || len(tx.Signatures) != 0 {
		return fmt.Errorf("expected one unsigned message")
	}
	msg, ok := tx.Msgs[0].(vm.MsgAddPackage)
	if !ok {
		return fmt.Errorf("expected MsgAddPackage")
	}
	if err := msg.ValidateBasic(); err != nil {
		return err
	}
	if chain == "" {
		return nil
	}
	payload, err := tx.GetSignBytes(chain, account, sequence)
	if err != nil {
		return err
	}
	fmt.Printf("%x\n", sha256.Sum256(payload))
	return nil
}

func main() {
	if len(os.Args) == 2 && os.Args[1] == "--validate-only" {
		if err := check("", 0, 0); err != nil {
			log.Fatal(err)
		}
		return
	}
	if len(os.Args) != 4 {
		log.Fatal("expected --validate-only or chain ID, account number and sequence")
	}
	account, err := strconv.ParseUint(os.Args[2], 10, 64)
	if err != nil {
		log.Fatal(err)
	}
	sequence, err := strconv.ParseUint(os.Args[3], 10, 64)
	if err != nil {
		log.Fatal(err)
	}
	if err := check(os.Args[1], account, sequence); err != nil {
		log.Fatal(err)
	}
}
