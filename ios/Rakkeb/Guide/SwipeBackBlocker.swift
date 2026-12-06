import SwiftUI
import UIKit

/// Turns off the navigation stack's swipe-back gestures while `isBlocking` is true.
///
/// iOS 26 lets a swipe anywhere in the content go back, so turning the 3D model with a sideways drag popped the
/// guide. Leaving is the back button's job there. The gestures get back the values they had before, when blocking
/// stops, when the guide disappears, and when the view is torn down.
struct SwipeBackBlocker: UIViewControllerRepresentable {
    var isBlocking = true

    func makeUIViewController(context: Context) -> Controller { Controller() }

    func updateUIViewController(_ controller: Controller, context: Context) {
        controller.isBlocking = isBlocking
        controller.apply()
    }

    static func dismantleUIViewController(_ controller: Controller, coordinator: ()) {
        controller.restore()
    }

    final class Controller: UIViewController {
        var isBlocking = true
        private weak var navigation: UINavigationController?
        /// What the two gestures were set to before this blocker turned them off; nil while it is not blocking.
        private var saved: (edge: Bool, content: Bool)?

        override func viewWillAppear(_ animated: Bool) {
            super.viewWillAppear(animated)
            apply()
        }

        // the controller may only be parented under the stack once it has appeared
        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            apply()
        }

        override func viewWillDisappear(_ animated: Bool) {
            super.viewWillDisappear(animated)
            restore()
        }

        override func didMove(toParent parent: UIViewController?) {
            super.didMove(toParent: parent)
            if parent == nil { restore() } else { apply() }
        }

        func apply() {
            guard isBlocking, viewIfLoaded?.window != nil else { return restore() }
            if navigation == nil { navigation = navigationController ?? parent?.navigationController }
            guard let navigation, saved == nil else { return }
            saved = (navigation.interactivePopGestureRecognizer?.isEnabled ?? true,
                     navigation.interactiveContentPopGestureRecognizer?.isEnabled ?? true)
            navigation.interactivePopGestureRecognizer?.isEnabled = false
            navigation.interactiveContentPopGestureRecognizer?.isEnabled = false
        }

        func restore() {
            guard let saved, let navigation else { return }
            navigation.interactivePopGestureRecognizer?.isEnabled = saved.edge
            navigation.interactiveContentPopGestureRecognizer?.isEnabled = saved.content
            self.saved = nil
        }
    }
}
