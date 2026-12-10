# Tavern Offers credits

## English demo narration

The Tavern team wrote the English script for the 73-second Foo NFT #1 walkthrough and recorded the market, receipts and ownership screens. We synthesized the narration locally with hexgrad’s **Kokoro-82M v1.0**. We blended the American English voice styles `af_heart` (80%) and `af_bella` (20%). The model repository identifies the weights as Apache-2.0 and lists the voice styles and training-data acknowledgements. [Model card](https://huggingface.co/hexgrad/Kokoro-82M) · [Voice list](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) · [Training-data credits](https://huggingface.co/hexgrad/Kokoro-82M#creative-commons-attribution)

We used thewh1teagle’s **kokoro-onnx 0.6.1** (MIT) to run the model. The ONNX model and voice pack came from the project's `model-files-v1.0` release. The submission includes the rendered MP4 and its English transcript. Reviewers can play the film without installing speech software or downloading model weights. [Python package](https://pypi.org/project/kokoro-onnx/0.6.1/) · [Tool license](https://github.com/thewh1teagle/kokoro-onnx/blob/main/LICENSE) · [Model and voice pack release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) · [Film transcript](evidence/foo721-film-transcript.json)

## Gno and the collection examples

Tavern Offers is built on [Gno.land](https://gno.land/). Its contracts use the Gno runtime and the GRC-721 library. The pinned Gno distribution credits NewTendermint, LLC (2025) and identifies its license as the GNO Network General Public License v6 or later, subject to the exceptions stated upstream. [Pinned GRC-721 source](https://github.com/gnolang/gno/tree/296f29ac3a70e2110bdc84c0975aa43625b31132/examples/gno.land/p/nt/grc721/v0) · [Pinned upstream license and attribution terms](https://github.com/gnolang/gno/blob/296f29ac3a70e2110bdc84c0975aa43625b31132/LICENSE.md)

- **Foo NFT.** The local interoperability tests exercise the upstream Foo NFT example from the Gno repository. Tavern’s Onyx demo mints a single sample to the configured owner using the GRC-721 library. [Upstream example](https://github.com/gnolang/gno/tree/9c8eb132e483d6fd324d92c193e629ad65a98a37/examples/quarantined/gno.land/r/demo/foo721) · [Tavern Onyx demo](integrations/onyx-demo/foo721/foo721.gno)
- **Eventix Tickets.** The local tests use the upstream Eventix example in the `jjoptimist` namespace. Tavern added a resale interface for the first event. The separate Onyx demo mints one ticket at activation. [Upstream example](https://github.com/gnolang/gno/tree/9c8eb132e483d6fd324d92c193e629ad65a98a37/examples/quarantined/gno.land/r/jjoptimist/eventix) · [Local extension](integrations/partners/eventix/resale.gno) · [Tavern Onyx demo](integrations/onyx-demo/eventix/eventix.gno)

## Wallet, data and build tools

- Two wallets signed the five transactions in the public Foo NFT walkthrough using the Adena browser extension. [Adena](https://www.adena.app/) · [Sale evidence](evidence/foo721-adena-sale-onyx-v2.json)
- The December 10, 2026 Guardians holder-count comparison uses GnoScan collection data from Onbloc. The snapshot preserves the indexed collections used in that comparison. [GnoScan data](https://api.onbloc.xyz/v1/nft-collections?page=1&limit=100) · [Dated snapshot](evidence/guardians-mainnet-holders-2026-12-10.json)
- Cloudflare’s Wrangler builds the Worker and runs the local review preview. The pinned package declares MIT OR Apache-2.0. [Wrangler source](https://github.com/cloudflare/workers-sdk/tree/main/packages/wrangler) · [Pinned dependency](package.json)
