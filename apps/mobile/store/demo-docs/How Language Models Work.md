# How Language Models Work

## Text becomes tokens

A language model never sees letters or words the way you do. Before anything else, text is cut into small pieces called tokens. A token is often a whole common word like "the", a piece of a longer word like "learn" + "ing", or a single punctuation mark. As a rough rule, 100 tokens are about 75 English words.

Each token is turned into a list of numbers. Everything the model does after that is arithmetic on those numbers.

## Predicting the next token

At its core, a chatbot does one thing over and over: it looks at all the text so far and predicts which token is most likely to come next. It adds that token to the text, then predicts the next one, and the next. A long answer is just thousands of these small guesses in a row.

This is why answers appear word by word on the screen. The model is not reading a finished answer out loud; it is writing it one token at a time.

## How a model learns

A model starts with random numbers inside it, called parameters. During training it reads an enormous amount of text and plays a guessing game: hide the next token, guess it, check the real one, and nudge the parameters so the right guess becomes a little more likely. After billions of rounds, the model gets very good at continuing text.

Nobody writes rules like "Paris is the capital of France" into the model. Patterns like that are soaked up from the training text and stored, spread across billions of parameters.

## From text predictor to assistant

A model that only learned to continue text is not yet a helpful assistant. Ask it a question and it might continue with three more questions. So a second stage of training shows it many examples of good conversations: a request, then a helpful answer. People also rate pairs of answers, and the model is tuned toward the ones people prefer. This is what turns a text predictor into a chatbot that follows instructions.

## The context window

A model can only pay attention to a limited amount of text at once, called its context window. Everything it uses to answer, your question, the conversation so far and any documents you give it, has to fit inside this window. Text that falls outside it is simply not seen. Context windows have grown from a few pages to entire books, but they are still a limit to keep in mind.
