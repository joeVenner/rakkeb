import Foundation

/// One event of a `/v1/turn` stream (relay `src/routes/turn.ts`).
enum RelayEvent: Equatable, Sendable {
    /// Sent at once, so the phone can acknowledge before the answer starts.
    case ack(say: String)
    /// A piece of the spoken answer, with point markers already removed.
    case text(String)
    /// Outlines for something the answer points at.
    case point(PointHighlight)
    /// The model judged the words were not meant for it: no text follows.
    case quiet
    /// The turn finished; `truncated` when the model was cut off.
    case done(truncated: Bool)
    /// The turn failed; `code` is one of the relay's client-safe error codes.
    case failed(code: String)
}

/// SAM outlines for one phrase, in the snapshot's pixel space.
struct PointHighlight: Equatable, Sendable {
    let phrase: String
    let width: Double
    let height: Double
    /// Each object's outlines; each outline is a closed list of points.
    let outlines: [[[CGPoint]]]
}

extension RelayEvent {
    private struct Ack: Decodable { let say: String }
    private struct Text: Decodable { let delta: String }
    private struct Done: Decodable { let truncated: Bool? }
    private struct Failure: Decodable { let code: String }
    private struct Point: Decodable {
        struct Object: Decodable { let polygons: [[[Double]]] }
        let phrase: String
        let width: Double?
        let height: Double?
        let objects: [Object]
    }

    /// Longest caption delta or phrase we keep; the relay's own limits are far below this.
    private static let maxText = 4000
    /// Bounds the work a malformed or hostile point event can cause.
    private static let maxObjects = 16, maxPolygonsPerObject = 8, maxPointsPerPolygon = 512

    /// Decodes one server-sent event; nil for unknown names and malformed data (skipped, never fatal).
    static func decode(name: String, data: Data) -> RelayEvent? {
        let json = JSONDecoder()
        switch name {
        case "ack":
            return (try? json.decode(Ack.self, from: data)).map { .ack(say: String($0.say.prefix(maxText))) }
        case "text":
            return (try? json.decode(Text.self, from: data)).map { .text(String($0.delta.prefix(maxText))) }
        case "quiet":
            return .quiet
        case "done":
            return (try? json.decode(Done.self, from: data)).map { .done(truncated: $0.truncated ?? false) }
        case "error":
            return (try? json.decode(Failure.self, from: data)).map { .failed(code: String($0.code.prefix(64))) }
        case "point":
            guard let p = try? json.decode(Point.self, from: data) else { return nil }
            let outlines = p.objects.prefix(maxObjects).map { object in
                object.polygons.prefix(maxPolygonsPerObject).map { polygon in
                    polygon.prefix(maxPointsPerPolygon).compactMap { xy -> CGPoint? in
                        guard xy.count == 2, xy[0].isFinite, xy[1].isFinite else { return nil }
                        return CGPoint(x: xy[0], y: xy[1])
                    }
                }
            }
            return .point(PointHighlight(phrase: String(p.phrase.prefix(120)), width: p.width ?? 0, height: p.height ?? 0, outlines: outlines))
        default:
            return nil
        }
    }
}

/// Incremental server-sent-events parser (the subset the relay writes: `event:` and `data:` lines, blank line ends an
/// event). Fed raw bytes, because `URLSession.AsyncBytes.lines` drops the blank lines that end events.
struct SSEParser {
    private var line = Data()
    private var name = ""
    private var data = Data()
    private var hasData = false
    /// A single event larger than this is dropped: the relay's largest (a point event) stays far below it.
    static let maxEventBytes = 1 << 20

    /// Consumes bytes; returns the events they completed, in order.
    mutating func push<S: Sequence>(_ bytes: S) -> [RelayEvent] where S.Element == UInt8 {
        var out: [RelayEvent] = []
        for byte in bytes {
            if byte == UInt8(ascii: "\n") {
                if let event = endLine() { out.append(event) }
            } else if line.count < Self.maxEventBytes {
                line.append(byte)
            }
        }
        return out
    }

    /// Ends the stream: an event without its final blank line still counts.
    mutating func finish() -> [RelayEvent] {
        var out: [RelayEvent] = []
        if !line.isEmpty, let event = endLine() { out.append(event) }
        if let event = dispatch() { out.append(event) }
        return out
    }

    private mutating func endLine() -> RelayEvent? {
        var text = String(decoding: line, as: UTF8.self)
        line.removeAll(keepingCapacity: true)
        if text.hasSuffix("\r") { text.removeLast() }
        if text.isEmpty { return dispatch() }
        if text.hasPrefix(":") { return nil } // comment
        let (field, value) = Self.split(text)
        switch field {
        case "event": name = value
        case "data":
            if hasData { data.append(UInt8(ascii: "\n")) }
            if data.count + value.utf8.count <= Self.maxEventBytes { data.append(contentsOf: value.utf8) }
            hasData = true
        default: break
        }
        return nil
    }

    private mutating func dispatch() -> RelayEvent? {
        defer { name = ""; data.removeAll(keepingCapacity: true); hasData = false }
        guard hasData else { return nil }
        return RelayEvent.decode(name: name.isEmpty ? "message" : name, data: data)
    }

    private static func split(_ line: String) -> (String, String) {
        guard let colon = line.firstIndex(of: ":") else { return (line, "") }
        var value = line[line.index(after: colon)...]
        if value.hasPrefix(" ") { value = value.dropFirst() }
        return (String(line[..<colon]), String(value))
    }
}
