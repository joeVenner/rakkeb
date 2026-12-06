import Foundation

/// Decides on the phone, for free, whether a finished sentence was meant for the assistant (layers 1 and 2 of the
/// addressee check). Clear cases are decided here; unclear ones go to the relay, where the model may still stay quiet.
enum Addressee {
    enum Verdict: Equatable {
        /// Send it.
        case assistant(Reason)
        /// Keep listening; nothing leaves the phone.
        case someoneElse(Reason)
        /// No strong signal either way: send it, and let the model stay quiet if it was chatter.
        case unsure
    }

    enum Reason: Equatable {
        case wakeWord, command, trouble, followUp, stepWords, aimedAtPerson, noSignal
    }

    /// What the rules know about the moment the sentence was said.
    struct Context: Equatable {
        /// Words of the product and the current step, lowercased (`vocabulary(productName:stepTitle:)`).
        var vocabulary: Set<String> = []
        /// Seconds since the assistant last finished talking; nil when it has not spoken in this call.
        var secondsSinceAnswer: Double? = nil
    }

    /// A question soon after an answer is a follow-up to it.
    static let followUpWindow: Double = 12

    static func judge(_ text: String, context: Context) -> Verdict {
        let words = Self.words(text)
        guard !words.isEmpty else { return .someoneElse(.noSignal) }
        let phrase = " " + words.joined(separator: " ") + " "
        if words.contains(where: wakeWords.contains) { return .assistant(.wakeWord) }
        // recognition punctuation is unreliable: a question word near the start counts too ("so is this the one")
        let isQuestion = text.trimmingCharacters(in: .whitespacesAndNewlines).hasSuffix("?")
            || words.prefix(4).contains(where: questionStarts.contains)
        if personPhrases.contains(where: { phrase.contains(" \($0) ") }) {
            // "should I hold this here?" is still for the assistant: a question is never ruled out on a phrase alone
            return isQuestion ? .unsure : .someoneElse(.aimedAtPerson)
        }
        if commandPhrases.contains(where: { phrase.contains(" \($0) ") }) { return .assistant(.command) }
        if troublePhrases.contains(where: { phrase.contains(" \($0) ") }) { return .assistant(.trouble) }
        // right after an answer people reply with statements too ("no, the other side"): the strongest signal there is
        if let since = context.secondsSinceAnswer, since <= followUpWindow { return .assistant(.followUp) }
        let mentionsBuild = words.map(singular).contains { context.vocabulary.contains($0) || buildWords.contains($0) }
        if isQuestion, mentionsBuild { return .assistant(.stepWords) }
        if isQuestion || mentionsBuild || imperativeStarts.contains(words[0]) { return .unsure }
        return .someoneElse(.noSignal)
    }

    /// The content words of the product's name and the current step's title.
    static func vocabulary(productName: String, stepTitle: String) -> Set<String> {
        Set(words(productName + " " + stepTitle).filter { $0.count >= 3 && !fillers.contains($0) }.map(singular))
            .union(words(productName))
    }

    // MARK: word lists

    /// "Rakkeb" and the ways on-device recognition tends to write it.
    static let wakeWords: Set<String> = ["rakkeb", "rakeb", "rakib", "rakab", "rakkab", "rekab", "rackeb", "raqib"]

    /// Said to a person in the room, not to a voice assistant.
    static let personPhrases = ["pass me", "hand me", "grab me", "hold this", "can you hold", "could you hold", "can you grab", "could you grab", "can you pass", "could you pass",
        "come here", "come and help", "help me lift", "help me carry", "thanks love", "thank you love", "babe",
        "honey", "sweetheart", "mom", "mum", "dad"]

    /// Asking the assistant to do something.
    static let commandPhrases = ["next step", "previous step", "last step", "go back", "what's this", "what is this",
        "what's that", "what is that", "show me", "say that again", "repeat that", "is this right", "is that right",
        "did i do", "am i doing", "what do i do", "what now", "what's next", "what next", "which one", "where does",
        "where do", "how do i", "how does", "which way", "which side"]

    /// Someone stuck with the build, talking about it out loud.
    static let troublePhrases = ["doesn't fit", "does not fit", "won't fit", "won't go", "doesn't go", "is stuck",
        "it's stuck", "i'm stuck", "can't find", "cannot find", "is missing", "are missing", "too tight", "too loose",
        "is wobbly", "it wobbles", "upside down", "the wrong way", "back to front", "i'm confused", "i am confused",
        "not sure", "i don't know", "don't understand", "look right", "looks wrong", "help me"]

    /// Requests that start a sentence: not proof, but not chatter to drop either.
    static let imperativeStarts: Set<String> = ["check", "look", "tell", "explain", "help", "see", "show", "next",
        "done", "ready", "okay", "ok", "finished", "again", "repeat", "wait", "stop"]

    static let questionStarts: Set<String> = ["what", "what's", "which", "where", "where's", "how", "why", "when",
        "is", "are", "does", "do", "did", "can", "could", "should", "shall", "will", "would", "am"]

    /// Assembly words that point at the build whatever the step.
    static let buildWords: Set<String> = ["screw", "dowel", "cam", "lock", "bolt", "nut", "washer", "hinge", "panel",
        "shelf", "drawer", "door", "leg", "rail", "runner", "bracket", "plate", "hole", "peg", "pin", "nail", "key",
        "allen", "hex", "screwdriver", "hammer", "drill", "side", "top", "base", "back", "frame", "board", "part",
        "piece", "step", "manual", "instruction", "glide", "foot", "feet", "knob", "handle", "fitting", "connector"]

    private static let fillers: Set<String> = ["the", "and", "with", "into", "onto", "then", "from", "for", "add",
        "fit", "put", "join", "attach", "fix", "set", "turn", "push", "slide", "screw", "lay", "out", "this", "that",
        "your", "each", "place", "them", "they", "their", "its", "all", "both", "one", "two", "other", "inside",
        "outside", "over", "under", "make", "sure", "check", "end", "first", "last"]

    // MARK: helpers

    static func words(_ text: String) -> [String] {
        text.lowercased()
            .replacingOccurrences(of: "\u{2019}", with: "'")
            .split(whereSeparator: { !$0.isLetter && !$0.isNumber && $0 != "'" })
            .map(String.init)
    }

    /// "screws" → "screw", "shelves" → "shelf": enough for matching spoken part names.
    static func singular(_ word: String) -> String {
        if word.hasSuffix("ves"), word.count > 4 { return String(word.dropLast(3)) + "f" }
        if word.hasSuffix("s"), !word.hasSuffix("ss"), word.count > 3 { return String(word.dropLast()) }
        return word
    }
}
