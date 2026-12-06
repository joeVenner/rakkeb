import Testing
@testable import Rakkeb

struct AddresseeTests {
    private let step = Addressee.Context(vocabulary: Addressee.vocabulary(productName: "RAST", stepTitle: "Join the sides, top and rails"))

    private func judge(_ text: String, _ context: Addressee.Context? = nil) -> Addressee.Verdict {
        Addressee.judge(text, context: context ?? step)
    }

    @Test func theNameAlwaysGetsThrough() {
        #expect(judge("Rakkeb, pass me the next part") == .assistant(.wakeWord))
        #expect(judge("hey rakib is this right") == .assistant(.wakeWord))
    }

    @Test func wordsForAPersonInTheRoomAreSkipped() {
        #expect(judge("hold this for a second") == .someoneElse(.aimedAtPerson))
        #expect(judge("Pass me the screws") == .someoneElse(.aimedAtPerson))
        #expect(judge("Thanks love") == .someoneElse(.aimedAtPerson))
    }

    @Test func aQuestionIsNeverRuledOutOnAPhraseAlone() {
        #expect(judge("Should I hold this while I screw it?") == .unsure)
        #expect(judge("So is this the right piece") == .assistant(.stepWords))
        #expect(judge("How do I hold it") == .assistant(.command))
    }

    @Test func aStatementRightAfterAnAnswerIsAFollowUp() {
        let justAnswered = Addressee.Context(vocabulary: step.vocabulary, secondsSinceAnswer: 3)
        #expect(judge("No, the other one", justAnswered) == .assistant(.followUp))
        #expect(judge("Pass me the tape", justAnswered) == .someoneElse(.aimedAtPerson))
    }

    @Test func requestsAndConfusionAreNotDropped() {
        #expect(judge("check my work") == .unsure)
        #expect(judge("I'm confused") == .assistant(.trouble))
    }

    @Test func commandsAndTroubleGoToTheAssistant() {
        #expect(judge("What's next") == .assistant(.command))
        #expect(judge("ok go back") == .assistant(.command))
        #expect(judge("This one doesn't fit") == .assistant(.trouble))
        #expect(judge("I can't find the small dowel") == .assistant(.trouble))
    }

    @Test func aQuestionAboutTheStepGoesToTheAssistant() {
        #expect(judge("Which rail goes at the top?") == .assistant(.stepWords))
        #expect(judge("Do the screws go in first") == .assistant(.stepWords))
    }

    @Test func aQuestionRightAfterAnAnswerIsAFollowUp() {
        let justAnswered = Addressee.Context(vocabulary: step.vocabulary, secondsSinceAnswer: 4)
        let longAgo = Addressee.Context(vocabulary: step.vocabulary, secondsSinceAnswer: 60)
        #expect(judge("Are you sure?", justAnswered) == .assistant(.followUp))
        #expect(judge("Are you sure?", longAgo) == .unsure)
        #expect(judge("Yeah I told him already", longAgo) == .someoneElse(.noSignal))
    }

    @Test func weakSignalsAreLeftToTheRelay() {
        #expect(judge("Are we having dinner later?") == .unsure)
        #expect(judge("The sides look good") == .unsure)
    }

    @Test func chatterWithoutAnySignalIsSkipped() {
        #expect(judge("Yeah I told him already") == .someoneElse(.noSignal))
        #expect(judge("") == .someoneElse(.noSignal))
    }

    @Test func vocabularyKeepsContentWordsInSingular() {
        let words = Addressee.vocabulary(productName: "BILLY", stepTitle: "Fit the shelves and the back panel")
        #expect(words.contains("shelf"))
        #expect(words.contains("panel"))
        #expect(words.contains("billy"))
        #expect(!words.contains("the"))
    }
}
