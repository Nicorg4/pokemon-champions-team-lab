# Testing

Public tests must use synthetic fixtures or explicitly reviewed and anonymized examples. The original backup is a local-only integration input.

Characterization captures legacy output without assuming that legacy choices are correct. Regression tests assert mechanical or tactical invariants with evidence and a stated time boundary. Differential tests compare equivalent inputs between versions; differences must be explained, not blindly normalized.

Measure Analyze latency separately from browser boot and import. Record runtime environment, case IDs (synthetic public IDs), and errors. Report PASS, FAIL, or NOT VERIFIED. Never convert a timeout into a pass.

The initial static inspector checks embedded JavaScript syntax and known artifact hashes. It does not execute battle logic or validate legality.
