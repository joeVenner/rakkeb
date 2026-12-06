import SwiftUI

/// The web guide's identity made native: warm paper, near-black ink, hairlines and one accent for actions.
/// Values mirror the CSS custom properties in `demo/src/head.html`; change both together.
enum Theme {
    static let background = Color(hex: 0xF2F1EE)
    static let paper = Color(hex: 0xFBFAF8)
    static let sand = Color(hex: 0xE9E7E2)
    static let line = Color(hex: 0xD9D6CF)
    static let ink = Color(hex: 0x161615)
    static let ink2 = Color(hex: 0x3A3936)
    static let muted = Color(hex: 0x6D6B66)
    static let accent = Color(hex: 0xC4532C)
    static let accentSoft = Color(hex: 0xF5E4DC)
    static let sage = Color(hex: 0x3E6A4D)

    /// Geist, bundled (see `UIAppFonts`), scaled with Dynamic Type relative to `style`.
    static func text(_ size: CGFloat, _ weight: Weight = .regular, relativeTo style: Font.TextStyle = .body) -> Font {
        .custom(weight.geist, size: size, relativeTo: style)
    }

    /// Geist Mono for prices, article numbers and counts.
    static func mono(_ size: CGFloat, medium: Bool = false, relativeTo style: Font.TextStyle = .footnote) -> Font {
        .custom(medium ? "GeistMono-Medium" : "GeistMono-Regular", size: size, relativeTo: style)
    }

    enum Weight {
        case regular, medium, semibold
        var geist: String {
            switch self {
            case .regular: "Geist-Regular"
            case .medium: "Geist-Medium"
            case .semibold: "Geist-SemiBold"
            }
        }
    }

    static let radius: CGFloat = 12
    static let gutter: CGFloat = 16
}

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}
