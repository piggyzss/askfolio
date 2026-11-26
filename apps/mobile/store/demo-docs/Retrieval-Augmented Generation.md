# Retrieval-Augmented Generation

## The idea

Retrieval-augmented generation, or RAG, answers questions from your own documents instead of from the model's memory. When you ask something, the system first finds the passages in your documents that are most likely to contain the answer, then gives those passages to the model and asks it to answer using only them, citing each one.

The model still writes the answer, but the facts come from text you supplied and can check.

## Splitting documents into chunks

A long document is too big to hand over in one piece, and most of it would be irrelevant anyway. So documents are split into smaller pieces called chunks, often a few paragraphs each. Good chunking keeps related sentences together: splitting in the middle of an explanation leaves each half hard to understand.

## Finding the right passages

To find relevant chunks, each one is turned into an embedding: a list of numbers that captures its meaning. Your question is turned into an embedding too. Chunks whose numbers are close to the question's numbers are about similar things, even if they use different words. "How do plants make food?" can match a passage about photosynthesis that never uses the word "food".

Many systems combine this with a plain keyword search, then re-rank the best candidates so the most useful passages come first.

## Answering with citations

The chosen passages are placed in the model's context window together with the question and an instruction: answer only from these passages and mark which one supports each claim. The numbered marks in the answer link back to the exact text, so you can open the source and see the sentence the claim came from.

## Why RAG reduces hallucinations

RAG does not make a model perfect, but it changes the task. Instead of recalling facts from memory, the model reads and summarises text in front of it, which it does far more reliably. And when the documents do not contain the answer, the system can say so instead of guessing.
