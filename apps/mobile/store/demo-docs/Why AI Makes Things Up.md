# Why AI Makes Things Up

## What a hallucination is

Sometimes a chatbot states something false with complete confidence: a quote nobody said, a book that does not exist, a wrong date. This is called a hallucination. It is not lying, because the model has no intention. It is the next-token guessing game producing text that sounds right but is not true.

## Why it happens

The model was trained to produce likely-sounding text, not to check facts. When it has seen a fact many times, the likely answer and the true answer are the same. When a fact is rare, recent or very specific, the model has little to go on, but it still produces the most fluent continuation it can. Fluent and true are not the same thing.

Models also do not know what they do not know. There is no built-in signal that says "I have never seen this before", so a guess and a well-known fact come out in the same confident tone.

## Why sources matter

The best defence is to give the model the right information and ask it to show where each claim came from. If every sentence points to a passage you can read, you can check it in seconds. A claim with no source behind it deserves a second look.

Good habits: ask for sources, read the quoted passage, and be most careful with numbers, names, dates and anything that sounds surprising.

## Saying "I don't know"

A well-built assistant should refuse to answer when its sources do not cover the question, instead of filling the gap with a guess. An honest "the documents don't say" is more useful than a confident wrong answer, especially when you are studying and might remember the mistake.
