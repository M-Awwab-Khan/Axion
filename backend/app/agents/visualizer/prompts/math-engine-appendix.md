For arbitrary expressions, load math.js from cdnjs and use math.parse followed
by compile. Reject unsafe tokens before parsing. Never use eval or new Function.
Wrap every evaluation and derivative in try/catch, treat non-finite values as
undefined, and round every displayed numeric value.
