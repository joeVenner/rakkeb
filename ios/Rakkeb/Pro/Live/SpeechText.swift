import Foundation

/// Text helpers for the live call: which part of a streaming answer is ready to be spoken, and whether a
/// transcript is worth sending at all.
enum SpeechText {
    /// Splits off the complete sentences of `text` after `offset` (in UTF-16 units of what was already spoken).
    /// A sentence ends at `.`, `?` or `!` followed by a space; a trailing one waits for more text, since the stream
    /// may still be mid-number ("2.5") or mid-sentence.
    static func completeSentences(in text: String, after offset: Int) -> (sentences: [String], offset: Int) {
        let units = Array(text.utf16)
        guard offset < units.count else { return ([], offset) }
        var sentences: [String] = []
        var start = offset
        var i = offset
        while i < units.count - 1 {
            let unit = units[i]
            let isEnd = unit == 46 || unit == 63 || unit == 33 // . ? !
            if isEnd, units[i + 1] == 32 || units[i + 1] == 10 {
                let piece = String(decoding: units[start...i], as: UTF16.self).trimmingCharacters(in: .whitespacesAndNewlines)
                if !piece.isEmpty { sentences.append(piece) }
                start = i + 1
            }
            i += 1
        }
        return (sentences, start)
    }

    /// Whatever is left after the last complete sentence, for when the answer has finished.
    static func remainder(of text: String, after offset: Int) -> String? {
        let units = Array(text.utf16)
        guard offset < units.count else { return nil }
        let rest = String(decoding: units[offset...], as: UTF16.self).trimmingCharacters(in: .whitespacesAndNewlines)
        return rest.isEmpty ? nil : rest
    }

    static func wordCount(_ text: String) -> Int {
        text.split(whereSeparator: { $0.isWhitespace }).count
    }

    /// True when most of `heard` is words the assistant just said: its own voice leaking back into the microphone.
    static func isEcho(_ heard: String, of spoken: [String], threshold: Double = 0.7) -> Bool {
        // only content words count: "is this the right one" shares its small words with any answer
        let heardWords = words(heard).filter(isContentWord)
        guard heardWords.count >= 2 else { return false }
        let spokenWords = Set(spoken.flatMap(words).filter(isContentWord))
        guard !spokenWords.isEmpty else { return false }
        let overlap = heardWords.filter(spokenWords.contains).count
        return Double(overlap) / Double(heardWords.count) >= threshold
    }

    private static let stopwords: Set<String> = ["this", "that", "with", "then", "them", "they", "there", "here",
        "what", "which", "where", "when", "your", "have", "from", "into", "just", "like", "does", "will", "should"]

    private static func isContentWord(_ word: String) -> Bool { word.count >= 4 && !stopwords.contains(word) }

    private static func words(_ text: String) -> [String] {
        text.lowercased().split(whereSeparator: { !$0.isLetter && !$0.isNumber && $0 != "'" }).map(String.init)
    }
}
