import Foundation
import Testing
@testable import Rakkeb

struct CatalogueTests {
    func product(price: Double = 199, article: String = "304.499.08") -> Product {
        Product(id: "lack", name: "LACK", article: article, room: "salon", price: price, minutes: 10, kind: "Side table",
                dims: "55 × 55 × 45 cm", level: "Very easy", steps: 5, stepTitles: Array(repeating: "Step", count: 5), url: nil, pdf: nil)
    }

    @Test func bundledCatalogueLoads() throws {
        // hosted unit tests run inside the app, so Bundle.main is the app bundle
        let c = try Catalogue.bundled()
        #expect(c.products.count >= 22)
        #expect(Set(c.products.map(\.id)).count == c.products.count)
        #expect(c.products.allSatisfy { $0.steps > 0 && $0.price > 0 && $0.stepTitles.count == $0.steps })
    }

    @Test func refusesAnotherVersionOrAnEmptyList() {
        #expect(throws: Catalogue.LoadError.unsupportedVersion(2)) {
            try Catalogue.decode(Data(#"{"version":2,"rooms":{},"products":[]}"#.utf8))
        }
        #expect(throws: Catalogue.LoadError.empty) {
            try Catalogue.decode(Data(#"{"version":1,"rooms":{},"products":[]}"#.utf8))
        }
        let mismatched = #"{"version":1,"rooms":{},"products":[{"id":"x","name":"X","article":"1","room":"salon","price":1,"minutes":1,"kind":"k","dims":"d","level":"l","steps":2,"stepTitles":["only one"],"url":null,"pdf":null}]}"#
        #expect(throws: Catalogue.LoadError.inconsistent("x")) { try Catalogue.decode(Data(mismatched.utf8)) }
    }

    @Test func formatsPricesLikeTheWeb() {
        #expect(product(price: 199).priceLabel == "199 MAD")
        #expect(product(price: 69.9).priceLabel == "69,90 MAD")
    }

    @Test func searchMatchesNamesKindsAndArticleNumbers() {
        let p = product()
        #expect(p.matches("", roomLabel: "Living room"))
        #expect(p.matches("lack", roomLabel: "Living room"))
        #expect(p.matches("side", roomLabel: "Living room"))
        #expect(p.matches("living", roomLabel: "Living room"))
        #expect(p.matches("304 499", roomLabel: "Living room"))
        #expect(p.matches("30449908", roomLabel: "Living room"))
        #expect(p.matches("lack side", roomLabel: "Living room"))
        #expect(p.matches("living lack", roomLabel: "Living room"))
        #expect(!p.matches("lack shelf", roomLabel: "Living room"))
        #expect(!p.matches("12", roomLabel: "Living room"))
        #expect(!p.matches("billy", roomLabel: "Living room"))
    }

    @Test func searchFoldsUmlauts() {
        let p = Product(id: "bekvam", name: "BEKVÄM", article: "204.871.75", room: "cuisine", price: 69.9, minutes: 15,
                        kind: "Spice rack", dims: "", level: "Easy", steps: 4, stepTitles: Array(repeating: "Step", count: 4), url: nil, pdf: nil)
        #expect(p.matches("bekväm", roomLabel: "Kitchen"))
        #expect(p.matches("bekvaem", roomLabel: "Kitchen"))
    }

    @Test func linkPolicy() {
        let root = URL(fileURLWithPath: "/app/Web")
        typealias C = GuideWebView.Coordinator
        #expect(C.route(URL(fileURLWithPath: "/app/Web/guide.html"), webRoot: root) == .allow)
        // a phone's bundle lives under /private/var: read access must keep that spelling, not the standardized /var
        let devicePage = URL(string: "file:///private/var/containers/Bundle/Application/X/Rakkeb.app/Web/guide.html#bekvam")!
        #expect(C.readAccessRoot(for: devicePage).path == "/private/var/containers/Bundle/Application/X/Rakkeb.app/Web")
        #expect(C.route(URL(fileURLWithPath: "/app/Web/../secret.txt"), webRoot: root) == .refuse)
        #expect(C.route(URL(fileURLWithPath: "/app/WebEvil/x.html"), webRoot: root) == .refuse)
        #expect(C.route(URL(string: "https://www.ikea.com/ma/fr/")!, webRoot: root) == .external)
        #expect(C.route(URL(string: "https://ikea.com/x")!, webRoot: root) == .external)
        #expect(C.route(URL(string: "https://evil.com/ikea.com")!, webRoot: root) == .refuse)
        #expect(C.route(URL(string: "https://notikea.com/")!, webRoot: root) == .refuse)
        #expect(C.route(URL(string: "http://example.com")!, webRoot: root) == .refuse)
        #expect(C.route(URL(string: "javascript:alert(1)")!, webRoot: root) == .refuse)
        #expect(C.route(URL(fileURLWithPath: "/app/Web/guide.html"), webRoot: nil) == .refuse)
    }
}
