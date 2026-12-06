import SwiftUI

/// One product's guide: the bundled 3D guide in a web view under a native bar, with a live call docked under it
/// while one runs.
struct GuideScreen: View {
    let product: Product
    let catalogue: Catalogue
    let store: ProgressStore

    /// Nil when this build has no Pro relay (every release build until accounts exist), which hides the Ask button.
    private let relay = RelayConfig.current.map { RelayClient(config: $0) }
    /// Consent or sign-in is showing before a call.
    @State private var isGateOpen = false
    /// The live call, while one runs: the guide stays on screen with the camera in a tile over it.
    @State private var call: LiveCall?
    @State private var isCameraExpanded = false
    @State private var diagnostics: [String] = []
    @State private var isLoaded = false

    private var currentStep: Int { store.progress(for: product.id)?.step ?? 0 }

    var body: some View {
        VStack(spacing: 0) {
            GuideWebView(productID: product.id, store: store, knownIDs: Set(catalogue.products.map(\.id)),
                         onDiagnostic: diagnosticSink, onReady: { withAnimation(.easeOut(duration: 0.35)) { isLoaded = true } })
                .overlay(alignment: .bottom) { diagnosticsView }
                .accessibilityHidden(!isLoaded || isCameraExpanded)
                .overlay {
                    if !isLoaded { LoadingCover(label: "Setting out the parts").transition(.opacity) }
                }
                .overlay {
                    if let call { CallTile(call: call, isExpanded: $isCameraExpanded) }
                }
                // full-bleed only for the guide itself: the call panel below keeps clear of the home indicator
                .ignoresSafeArea(.container, edges: call == nil ? .bottom : [])
            if let call {
                CallPanel(call: call, onResume: resumeCall, onLostAccess: lostAccess, onEnd: endCall)
                    .id(ObjectIdentifier(call))
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.spring(response: 0.4, dampingFraction: 0.9), value: call == nil)
        .background(Theme.background)
        // dragging the model sideways must turn it, not leave: only the back button closes the guide
        .background(SwipeBackBlocker().frame(width: 0, height: 0))
        .navigationTitle(product.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Theme.background, for: .navigationBar)
        .toolbar {
            if relay != nil, call == nil {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { isGateOpen = true } label: { Label("Ask", systemImage: "camera.viewfinder") }
                        .accessibilityHint("Starts a live call with the assistant, with the camera over your build")
                }
            }
        }
        #if DEBUG
        // `-openAsk YES` (with `-openProduct <id>`) opens the assistant at launch, for screenshots without tapping
        .task { if relay != nil, UserDefaults.standard.bool(forKey: "openAsk") { isGateOpen = true } }
        #endif
        // safety net: a load that never reports back must not hide the guide for good
        .task {
            guard (try? await Task.sleep(for: .seconds(8))) != nil, !isLoaded else { return }
            withAnimation { isLoaded = true }
        }
        // the guide stays usable during a call: questions follow the step the person moves to
        .onChange(of: currentStep) { _, step in call?.setStep(step) }
        .onDisappear { call?.end() }
        .fullScreenCover(isPresented: $isGateOpen) {
            if let relay {
                ProGate(client: relay, onReady: { isGateOpen = false; startCall() }, onClose: { isGateOpen = false })
            }
        }
    }

    private func startCall() {
        guard let relay, call == nil else { return }
        isCameraExpanded = false
        call = LiveCall(product: product, stepIndex: currentStep, client: relay)
    }

    /// A paused call has released the camera and microphone and never starts again: resume is a new call.
    private func resumeCall() {
        guard let relay else { return }
        call?.end()
        call = LiveCall(product: product, stepIndex: currentStep, client: relay)
    }

    private func endCall() {
        call?.end()
        call = nil
        isCameraExpanded = false
    }

    /// The relay refused the session: end the call and ask to sign in again.
    private func lostAccess() {
        endCall()
        // the refused session is dropped, so the gate asks to sign in instead of starting a call that fails again
        relay?.signOut()
        if relay?.needsSignIn == true { isGateOpen = true }
    }

    /// Debug builds launched with `-showDiagnostics YES` show what the guide page reports; otherwise nothing is
    /// injected (failed loads still go to the system log).
    private var diagnosticSink: (@MainActor (String) -> Void)? {
        #if DEBUG
        guard UserDefaults.standard.bool(forKey: "showDiagnostics") else { return nil }
        return { text in diagnostics = Array((diagnostics + [text]).suffix(6)) }
        #else
        return nil
        #endif
    }

    @ViewBuilder private var diagnosticsView: some View {
        #if DEBUG
        if !diagnostics.isEmpty {
            Text(diagnostics.joined(separator: "\n"))
                .font(.system(size: 11, design: .monospaced))
                .foregroundStyle(.white)
                .padding(8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(.black.opacity(0.75), in: RoundedRectangle(cornerRadius: 8))
                .padding(12)
                .textSelection(.enabled)
        }
        #endif
    }
}
