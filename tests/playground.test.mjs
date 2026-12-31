import assert from "node:assert/strict";
import test from "node:test";
import { PlaygroundError, run } from "../assets/interpreter.mjs";
import { samples } from "../build/playground.mjs";

test("the four compiler-checked examples give their initial results", () => {
	assert.deepEqual(samples.map(s => run(s.source, s.args).value), [65n, 0n, 0x12345000n, false]);
});

test("changing the source and argument changes the result and steps", () => {
	const { source } = samples[0];
	for (let byte = 0; byte <= 255; byte++) {
		const result = run(source, String(byte));
		assert.equal(result.value, BigInt("0123456789ABCDEF".charCodeAt(byte & 15)));
	}
	const changed = run(source.replace("0x0f", "0x07"), "0b1010");
	assert.equal(changed.value, 50n);
	assert.deepEqual(changed.trace, [["byte", 10n], ["index", 2n]]);
});

test("the lookup needs a bound even when the supplied input fits", () => {
	const { source } = samples[0];
	assert.throws(() => run(source.replace("0x0f", "0x1f"), "1"), /reach 31/);
	assert.throws(() => run(source.replace("byte & 0x0f", "(byte & 15) + 1"), "1"), /reach 16/);
	assert.throws(() => run(source.replace("byte & 0x0f", "byte"), "0"), /reach 255/);
	assert.throws(() => run(source.replace("0123456789ABCDEF", ""), "0"), /empty string/);
});

test("new functions use Wyst precedence, width and sign", () => {
	assert.equal(run("fn odd(x: u64) -> bool { return x & 1 == 1 }", "0xffff_ffff_ffff_ffff").value, true);
	assert.equal(run("fn inc(x: u64) -> u64 { return x + 1 }", "0xffff_ffff_ffff_ffff").value, 0n);
	assert.equal(run("fn next(x: i8) -> i8 { return x + 1 }", "127").value, -128n);
	assert.equal(run("fn half(x: i32) -> i32 { return x >> 1 }", "-3").value, -2n);
	assert.equal(run("fn mask() -> u16 { return ~0 }", "").value, 65535n);
	assert.equal(run("fn scale(x: u32) -> u32 { return 1 + x * 3 << 2 }", "2").value, 28n);
	assert.equal(run("fn check(x: u8, flag: bool) -> bool { return !flag && x > 0 }", "1, false").value, true);
});

test("runtime division follows ARM64 and constant errors stay errors", () => {
	const divide = "fn div(x: i8, y: i8) -> i8 { return x / y }";
	assert.equal(run(divide, "-128,-1").value, -128n);
	assert.equal(run(divide, "5,0").value, 0n);
	assert.equal(run(divide.replace("/", "%"), "-7,0").value, -7n);
	assert.throws(() => run(divide.replace("/ y", "/ 0"), "1,2"), /nonzero/);
	assert.throws(() => run("fn sum() -> u8 { return 255 + 1 }", ""), /outside/);
	assert.throws(() => run("fn bit(x: u8) -> u8 { return 1 << x }", "1"), /shift count/);
});

test("an early return skips later steps but both paths must type-check", () => {
	const source = "fn clip(x: i16) -> i16 { if x < 0 { return 0 } const y = x + 1 return y }";
	assert.deepEqual(run(source, "-1").trace, [["x", -1n], ["if", true]]);
	assert.equal(run(source, "4").value, 5n);
	assert.throws(() => run(source.replace("return y", "return true"), "-1"), /Expected i16/);
});

test("invalid input and unsupported operations fail with playground messages", () => {
	assert.throws(() => run(samples[1].source, "256, 1"), /0 to 255/);
	assert.throws(() => run(samples[1].source, "1"), /2 arguments/);
	const source = "fn probe() -> u8 { return unknown }";
	assert.throws(() => run(source, ""), e => e instanceof PlaygroundError && e.offset === source.indexOf("unknown"));
	for (const body of ["for {}", "return window.alert()", "return 1 } fn f() {", "return " + "-".repeat(500)]) {
		assert.throws(() => run(`fn f() -> u8 { ${body} }`, ""), PlaygroundError);
	}
	assert.throws(() => run(" ".repeat(4097), ""), PlaygroundError);
});
