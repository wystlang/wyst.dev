---
title: Compiler status
summary: Wyst is experimental and has no version number. Its compiler, wync, targets ARM64.
---

## Availability

There is no public download of `wync`. Its source is in the private
`wystlang/wyst` repository. The public [website repository](https://github.com/wystlang/wyst.dev)
contains the site, documentation, and examples.

- Edit and run small functions in the [playground](/playground/).
  It uses a browser interpreter for a subset of Wyst.
- Read [Hello, world!](/docs/hello-world/#how-it-works) and inspect the
  [machine code](/docs/code-generation/#an-example) without installing anything.
- With access to `wystlang/wyst`, you can [build wync](/docs/installation/)
  and [run the example](/docs/hello-world/#build-and-run) on QEMU.

## Targets

`wync build` writes an [AArch64 ELF executable](/docs/elf-output/).
With `--raw`, it writes a [raw image](/docs/elf-output/#raw-image).
[Vale](/docs/vale/), an operating system written in Wyst, runs on QEMU `virt` and on
a Mac Studio with the M1 Ultra.

## Feature support

Feature names link to the documentation. Support links lead to
current limits and workarounds.

| Feature | Support |
| --- | --- |
| [Build](/docs/compiler/) and [format](/docs/formatting/) | Implemented |
| [Layout files](/docs/layout-files/) and [code generation](/docs/code-generation/) | Implemented |
| [Function calls](/docs/functions/), [branches and range loops](/docs/control-flow/) | Implemented |
| [System registers](/docs/system-registers/) | Implemented |
| [Variables](/docs/constants-and-variables/) and [strings](/docs/values/#strings) | [Partial](#variables-and-strings) |
| [Local arrays](/docs/constants-and-variables/#local-arrays) and [index proofs](/docs/index-proofs/) | [Partial](#arrays-and-indexes) |
| [Addresses and slices](/docs/addresses/) | [Partial](#addresses-and-slices) |
| [`Option` and `Result`](/docs/options/) | [Partial](#option-and-result) |
| [Linear values](/docs/functions/#linear-values) | [Partial](#linear-values) |
| [Structs](/docs/structs/) and [enums](/docs/enums-and-bit-structs/) | [Partial](#structs-and-enums) |
| [Devices](/docs/registers/), [assembly](/docs/assembly/) and [boot](/docs/boot-and-exceptions/) | [Partial](#devices-assembly-and-boot) |
| [Type parameters](/docs/syntax/) | [Not implemented now](#type-parameters) |

## Implemented now

See [keywords and builtins](/docs/words/), [values](/docs/values/), and
[operators](/docs/operators/) for the forms that `wync` accepts.

You can [repeat lines of assembly](/docs/assembly/#repeated-lines) with
constant bounds. The compiler emits these three instructions with
immediates 1, 2 and 3.

```wyst
fn calls() {
  asm {
    for i in 1 ..< 4 {
      svc #i
    }
  }
}
```

[Character literals](/docs/values/#characters) hold one to eight bytes.
The first byte is the most significant.

```wyst
const clock_key: u32 = 'CLKM'

static_assert(clock_key == 0x434c_4b4d)
```

## Not implemented now

These forms are in the [grammar](/docs/syntax/) or the design. For
features outside the design, see [Not in the language](/docs/goals/#not-in-the-language).

### Type parameters

Type parameters and type arguments for types you declare are not
implemented now. For a type parameter, `wync` reports
`error: a type parameter is not implemented now`. The builtin types
`Option` and `Result` take type arguments.

### Variables and strings

- **Local variables.** A [local `var`](/docs/constants-and-variables/#locals)
  can hold a `bool`, an integer, a `#[bits]` struct, an enum, an address,
  an `Option`, a slice, or a struct value. It can also reserve space for
  a [local array](#arrays-and-indexes). For a `string`, use a local `const`
  or a `var` of type `Option<string>`. For a `Result`, use a local `const`.
- **Entry parameters.** The entry cannot take a `string`, even in an
  `Option` or a `Result`. A function that a call starts can take a
  `string` or return one.
- **Strings in memory.** Only a constant table can hold a `string` in
  memory. This excludes module variables, fields of other structs, and
  addresses such as `@string`, even with an `Option`. In a record, keep
  the bytes in an array and store their count in another field.
- **Table records.** If a struct in a constant table has a `string`
  field, load each field separately. You cannot load the whole record
  with `load(@names[0])`.

### Arrays and indexes

- **Local arrays.** Declare `var a: [2]u8` without an initial value.
  Each element starts at 0. Use `store(@a[0], 1)` to write an element.
  You can pass `@a` to a [`lend` parameter](/docs/addresses/#lent-addresses).
- **Array values.** You cannot pass an array by value or assign it to a
  local or module variable. Use an address or a slice. To copy an array,
  use `store(p, load(q))` with the same element type and count at both
  addresses. This is the only use of `load` on a whole array.
- **Array literals.** Use `[1, 2]` in a constant table, in a `store` to
  an array, or for an array field in a struct literal in `store`. For
  arrays larger than 4096 bytes, `store` accepts only the empty literal
  `[]` or a copy from another array.
- **Large tables.** A constant table with a literal value can hold up
  to 65536 bytes. For a larger `[N]u8` table, put the bytes in a
  [file](/docs/constants-and-variables/#files-of-data).
- **Iteration.** If the elements are options or enums with values,
  use an index in place of `for x in s`. Use `for i in 0 ..< len(s)`
  for a slice or `for i in 0 ..< N` for an array of length `N`.
  Access each element with `@s[i]`.
- **Remainders.** For `@s[x % len(s)]`, the compiler cannot prove the
  bound from the remainder alone. Put the remainder in a local `const`
  named `at` and test `if at >= len(s) { return }` before you use `@s[at]`.
- **Variable bounds.** The [proof for `x < n`](/docs/index-proofs/#tests-against-a-parameter)
  fails if `n` is a module variable or a value of `n` needs another such
  proof. The proof does not carry over to a local `var` or module variable
  that gets `x`. The test `x <= n` gives no such proof. Compare `x` or `n`
  with a constant, as in `if x >= 8 { return }`.

### Addresses and slices

- **Taking an address.** You can take the address of a local array,
  but not of another local, a parameter, or a module variable. For a
  constant table, use `@table`. For an address constant, use its name
  without `@`.
- **Address types.** For `@T`, use a [supported target type](/docs/addresses/#address-types).
  For example, `@@bool` and `@[2][2]u8` are not implemented now.
- **Lending.** You cannot put `lend` before an `Option` or `Result`
  that holds an address or a slice. Unwrap it and pass the address
  or slice to a `lend` parameter.
- **Slice views.** A [view](/docs/addresses/#views) of type `@[]F`
  needs an array address. To get `@[]u8` from a `@Note` of 12 bytes,
  first take a view as `@[12]u8`. Then take a view or slice of the array.
- **Conversions.** [`bitcast`](/docs/addresses/#bitcast) cannot change
  the width of an integer. To make an address from a `u8`, `u16`, or
  `u32`, first use `widen` to make a `u64`.
- **Layout symbols in tables.** Use the [start of a `code` or `rodata` section](/docs/layout-files/#section-addresses).
  The target must be a plain struct in the module of the table. For
  an array such as `[64]u8`, put the array in a field of that struct.

### Option and Result

- **The `?` operator.** You cannot use `?` inside an expression such as
  `return f()?`. Write `const x = f()?` and then `return x`.
- **Module declarations.** Give an `Option` constant or variable its
  type, as in `const copy: Option<u16> = port`. For an `Option` of a
  plain struct or address, use a local `const` in place of a module
  constant, or unwrap the value with `else`, `?`, or `match`.
- **Constant tables.** The only `Option` value in a constant table is
  `.None` for an `Option` of an address.
- **Result storage.** You cannot keep a [`Result`](/docs/options/#result)
  in memory, a local `var`, a module variable, or a module constant.
  Use a local `const` and unwrap it with `else`, `?`, or `match`.
- **Result types.** An `Option` cannot hold a `Result`. A `Result`
  cannot hold an `Option`, another `Result`, an enum with values, or
  a linear value.
- **Result operations.** You cannot compare two results with `==` or
  `!=`, pass a `Result` to a naked function, or use `undo` in a function
  that returns a `Result`.

### Linear values

- **Parameters.** Use `xfer` for an `Option` parameter that holds a
  linear value. To lend the value, unwrap the `Option` first.
- **Storage.** To keep a [linear value in memory](/docs/functions/#linear-values-in-memory),
  use an `Option` of a linear `#[bits]` struct in a plain struct at an
  address. Memory cannot hold the linear value alone or an `Option` of
  a linear struct with no fields. Module variables, local arrays, and
  constant tables cannot hold linear values, even in an `Option`.

### Structs and enums

- **Field types.** Use a [plain struct field type](/docs/structs/#plain-structs).
  For example, a slice cannot be a field.
- **Struct values.** A [struct value](/docs/structs/#struct-values) takes
  at most 8 registers, or 7 inside an `Option` or `Result`. If a field
  such as an array or address prevents use of the struct as a value,
  pass the address of the struct and load each field separately. Use a
  literal to store the whole struct.
- **Large structs.** For a struct larger than 4096 bytes, `store` accepts
  only `{}` as a literal. If 0 is valid for each field, store `{}` and
  then write each field.
- **Module variables.** A module variable cannot hold a plain struct
  with fields, even in an `Option`. Use a local `const` or an address.
- **Field order.** Use unsigned fields for an [order of two fields](/docs/structs/#order-of-two-fields).
  In memory, an `Option` cannot hold a struct with such an order or a
  struct that is not a value. Use a separate `bool` field to indicate
  whether the struct is present.
- **Field limits.** A [limit](/docs/structs/#fields-with-a-limit) can
  apply to an unsigned integer, an array of unsigned integers, or an
  `Option` of an unsigned integer. It cannot apply to `Option<i64>` or
  an array of `Option`. A naked function cannot load an `Option` field
  with a limit.
- **Variant types.** For a variant that holds an address, use the
  address of an integer or plain struct. A slice, an `Option` of an
  address, and other addresses such as `@bool` are not implemented now.
  Use a variant without a value for the case with no address.
- **Variant constants.** A variant that holds an address cannot be a
  constant, a constant table entry, or the initial value of a module
  variable. Start with a variant without an address, then assign or
  store the variant with the address.

### Devices, assembly and boot

- **Modules.** You cannot use `pub` on a device or use a device or
  vector table from another [module](/docs/modules/#pub). Export a
  function that accesses the device.
- **Device parameters.** Pass the address `@gic` to a parameter
  `gic: @Gic`. You cannot pass the device by value as `gic: Gic`.
- **Register maps.** Keep the address of a register map in a local
  `const` or parameter. A module variable or an `Option` cannot hold it.
- **Repeated assembly.** In [repeated lines](/docs/assembly/#repeated-lines),
  an expression that uses the index has type `u64`. Negative values
  such as `#-8 * i` are not implemented now.
- **Entry and naked functions.** These functions cannot take `u8`,
  `u16`, `u32`, or an enum without values or a `#[bits]` struct backed
  by one of these types. The entry also excludes these types in a
  plain struct field, an `Option`, or an enum variant. Take a `u64`,
  then use `truncate` in a function that is not naked. A
  [naked function](/docs/boot-and-exceptions/#parameters) also cannot
  take an enum with values.
- **Parameter limits.** Only a function that a call starts can have a
  [parameter with a limit](/docs/functions/#parameters-with-a-limit).
  Use an unsigned integer parameter. The entry and naked functions
  cannot have parameter limits.
