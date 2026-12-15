import { describe, it, expect } from 'vitest';
import { getParameterNames, getParameterName } from '../src';

describe('reflection', () => {
  describe('getParameterNames', () => {
    it('should extract parameter names from a simple function', () => {
      function testFunc(a: string, b: number, c: boolean) {
        return a + b + (c ? 1 : 0);
      }

      const result = getParameterNames(testFunc);
      expect(result).toEqual(['a', 'b', 'c']);
    });

    it('should extract parameter names from an arrow function', () => {
      const arrowFunc = (x: string, y: number) => x.repeat(y);

      const result = getParameterNames(arrowFunc);
      expect(result).toEqual(['x', 'y']);
    });

    it('should extract parameter names from a function with default values', () => {
      function funcWithDefaults(a: string = 'default', b: number = 10) {
        return a + b;
      }

      const result = getParameterNames(funcWithDefaults);
      expect(result).toEqual(['a', 'b']);
    });

    it('should extract parameter names from a function with rest parameters', () => {
      function funcWithRest(a: string, ...rest: any[]) {
        return rest;
      }

      const result = getParameterNames(funcWithRest);
      expect(result).toEqual(['a', 'rest']);
    });

    it('should extract parameter names from a function with complex types', () => {
      function complexFunc(
        param1: string | number,
        param2: { prop: string } = { prop: 'default' },
        param3?: boolean,
      ) {
        return { param1, param2, param3 };
      }

      const result = getParameterNames(complexFunc);
      expect(result).toEqual(['param1', 'param2', 'param3']);
    });

    it('should return an empty array for a function with no parameters', () => {
      function noParams() {
        return 'no params';
      }

      const result = getParameterNames(noParams);
      expect(result).toEqual([]);
    });

    it('should handle async functions', () => {
      async function asyncFunc(
        param1: string,
        param2: number,
      ): Promise<string> {
        return param1 + param2;
      }

      const result = getParameterNames(asyncFunc);
      expect(result).toEqual(['param1', 'param2']);
    });

    it('should handle class methods', () => {
      class TestClass {
        method(a: string, b: number) {
          return a + b;
        }
      }

      const result = getParameterNames(new TestClass().method);
      expect(result).toEqual(['a', 'b']);
    });

    it('should throw TypeError for non-function inputs', () => {
      expect(() => getParameterNames('not a function' as any)).toThrow(
        TypeError,
      );
      expect(() => getParameterNames(123 as any)).toThrow(TypeError);
      expect(() => getParameterNames(null as any)).toThrow(TypeError);
      expect(() => getParameterNames(undefined as any)).toThrow(TypeError);
      expect(() => getParameterNames({} as any)).toThrow(TypeError);
    });

    it('should cache results for better performance', () => {
      function testFunc(a: string, b: number) {
        return a + b;
      }

      const result1 = getParameterNames(testFunc);
      const result2 = getParameterNames(testFunc);

      expect(result1).toBe(result2); // Should be the exact same array from cache
      expect(result1).toEqual(['a', 'b']);
    });

    it('should handle functions with destructuring parameters', () => {
      function funcWithDestructuring(
        { a, b }: { a: string; b: number },
        [c, d]: [boolean, string],
      ) {
        return { a, b, c, d };
      }

      const result = getParameterNames(funcWithDestructuring);
      // A destructuring pattern binds no single name; the slot keeps the index.
      expect(result).toEqual(['', '']);
    });

    it('should not split on commas inside defaults, strings and comments', () => {
      const func = new Function(
        'a = [1, 2]',
        "b = { x: 1, y: ')' }",
        'c = f(1, 2)',
        "d = 'p, q'",
        '/* e, */ e',
        '{ f, g }',
        'h',
        'return 0;',
      ) as (...args: any[]) => any;

      expect(getParameterNames(func)).toEqual([
        'a',
        'b',
        'c',
        'd',
        'e',
        '',
        'h',
      ]);
    });

    it('should handle functions with complex parameter names', () => {
      function funcWithComplexParams(
        _privateParam: string,
        $specialParam: number,
        paramWithUnderScore_: boolean,
      ) {
        return { _privateParam, $specialParam, paramWithUnderScore_ };
      }

      const result = getParameterNames(funcWithComplexParams);
      expect(result).toEqual([
        '_privateParam',
        '$specialParam',
        'paramWithUnderScore_',
      ]);
    });

    it('should return empty array when function parsing fails', () => {
      // Create a function that throws an exception when toString is called
      const weirdFunc = () => {};
      weirdFunc.toString = () => {
        throw new Error('Parsing error');
      };

      const result = getParameterNames(weirdFunc);
      expect(result).toEqual([]);
    });
    it('should handle function without matching closing parenthesis', () => {
      // Create a function with normal signature
      const func = function test(a: any, b: any) {
        return a + b;
      };
      // Manually override the toString method to simulate a parsing issue
      func.toString = () => 'function test(a, b';

      // Should handle gracefully and return empty array or default
      try {
        const paramNames = getParameterNames(func);
        expect(Array.isArray(paramNames)).toBe(true);
      } catch (e) {
        // If it throws, that's also valid behavior
        expect(e).toBeInstanceOf(TypeError);
      }
    });
  });

  describe('getParameterNames source forms', () => {
    // Built from source so the test transform cannot reformat the signature
    // (it adds parentheses around a lone arrow parameter).
    const fromSource = (source: string): ((...args: any[]) => any) =>
      (0, eval)(`(${source})`);

    it.each([
      ['value => value'],
      ['value => Math.max(value, 1)'],
      ['value => Math.max(1, value)'],
      ['value => value.trim()'],
      ['async value => value'],
      ['async value => await f(value, 2)'],
      ['(value) => Math.max(value, 1)'],
      ['async (value) => value'],
      ['function (value) { return f(1, 2); }'],
      ['async function named(value) { return f(1, 2); }'],
      ['function* gen(value) { yield f(1, 2); }'],
      ['$value => $value'],
    ])('reads the signature of %s, not its body', source => {
      const names = getParameterNames(fromSource(source));
      expect(names).toEqual([source.includes('$value') ? '$value' : 'value']);
    });

    it('reads a parameter named async', () => {
      expect(getParameterNames(fromSource('async => async'))).toEqual([
        'async',
      ]);
    });

    it('does not split on commas or parentheses inside a default RegExp', () => {
      expect(
        getParameterNames(
          fromSource(String.raw`function (pattern = /a,b/, id) {}`),
        ),
      ).toEqual(['pattern', 'id']);
      expect(
        getParameterNames(fromSource(String.raw`function (p = /\)/, id) {}`)),
      ).toEqual(['p', 'id']);
      expect(
        getParameterNames(
          fromSource(String.raw`function (p = /[)/,(]/gi, id) {}`),
        ),
      ).toEqual(['p', 'id']);
      expect(
        getParameterNames(
          fromSource(String.raw`function (p = /a\/,b/, q = [/,/], id) {}`),
        ),
      ).toEqual(['p', 'q', 'id']);
      expect(
        getParameterNames(fromSource(String.raw`(p = !/,/.test(x), id) => p`)),
      ).toEqual(['p', 'id']);
      expect(
        getParameterNames(
          fromSource(String.raw`function (p = typeof /,/, id) {}`),
        ),
      ).toEqual(['p', 'id']);
    });

    it('still reads a division in a default as a division', () => {
      expect(
        getParameterNames(fromSource('function (a = 1 / 2, b = a / 2, c) {}')),
      ).toEqual(['a', 'b', 'c']);
      expect(
        getParameterNames(
          fromSource('function (a = (1) / 2, b = x[0] / 2, c) {}'),
        ),
      ).toEqual(['a', 'b', 'c']);
    });

    it('reads Unicode parameter names whole', () => {
      expect(
        getParameterNames(fromSource('function sample(搜索, café, ñ_1) {}')),
      ).toEqual(['搜索', 'café', 'ñ_1']);
      expect(getParameterNames(fromSource('名 => 名'))).toEqual(['名']);
      expect(
        getParameterNames(fromSource('function (\\u0061b, ...ré) {}')),
      ).toEqual(['ab', 'ré']);
    });

    it('handles nested template literals inside default values', () => {
      expect(
        getParameterNames(
          fromSource('function (a = `outer ${`inner ),`}`, b) {}'),
        ),
      ).toEqual(['a', 'b']);
      expect(
        getParameterNames(
          fromSource("function (a = `pre ${ { k: `x ) y`, m: ')' } }`, b) {}"),
        ),
      ).toEqual(['a', 'b']);
      expect(
        getParameterNames(
          fromSource(
            "function (a = `val ${fn('`', /}/, /* ) */ `nested ${`deep )`}`)}`, b) {}",
          ),
        ),
      ).toEqual(['a', 'b']);
      expect(
        getParameterNames(
          fromSource(String.raw`function (a = ` + '`escaped \\${ ) ,` , b) {}'),
        ),
      ).toEqual(['a', 'b']);
      expect(
        getParameterNames(
          fromSource('function (a = `bs \\\\${`nested ),`}`, b) {}'),
        ),
      ).toEqual(['a', 'b']);
    });

    it('skips comments and computed property names before the parameter list', () => {
      expect(
        getParameterNames(
          fromSource('function /* (fake) */ real /* (fake2) */ (a, b) {}'),
        ),
      ).toEqual(['a', 'b']);
      expect(
        getParameterNames(fromSource('function foo // (fake)\n (a, b) {}')),
      ).toEqual(['a', 'b']);
      expect(
        getParameterNames(fromSource('/* (fake) */ (a, b) => a + b')),
      ).toEqual(['a', 'b']);
      expect(
        getParameterNames(
          fromSource('/* (fake) */ value => Math.max(value, 1)'),
        ),
      ).toEqual(['value']);
      expect(
        getParameterNames(
          fromSource(
            'async /* (fake) */ value /* (fake2) */ => Math.max(value, 1)',
          ),
        ),
      ).toEqual(['value']);
      expect(
        getParameterNames(fromSource('async /* (fake) */ => async')),
      ).toEqual(['async']);

      const computedMethod = () => {};
      computedMethod.toString = () =>
        "[getKey('a', 'b')](userId, page) { return userId + page; }";
      expect(getParameterNames(computedMethod)).toEqual(['userId', 'page']);

      const asyncComputedMethod = () => {};
      asyncComputedMethod.toString = () =>
        "async /* (c1) */ [Symbol.for('foo(bar)')] /* (c2) */ (id, name = `x ${`y )`}`) {}";
      expect(getParameterNames(asyncComputedMethod)).toEqual(['id', 'name']);

      const arrowInComputedMethod = () => {};
      arrowInComputedMethod.toString = () =>
        "[(() => 'k')()](x, y) { return x + y; }";
      expect(getParameterNames(arrowInComputedMethod)).toEqual(['x', 'y']);
    });
  });

  describe('getParameterName', () => {
    it('should return provided name when explicitly given', () => {
      class TestClass {
        method(a: string, b: number) {
          return a + b;
        }
      }

      const target = new TestClass();
      const result = getParameterName(target, 'method', 0, 'explicitName');
      expect(result).toBe('explicitName');
    });

    it('should automatically extract parameter name when not provided', () => {
      class TestClass {
        method(a: string, b: number) {
          return a + b;
        }
      }

      const target = new TestClass();
      const result0 = getParameterName(target, 'method', 0);
      const result1 = getParameterName(target, 'method', 1);

      expect(result0).toBe('a');
      expect(result1).toBe('b');
    });

    it('should return undefined for a destructured parameter', () => {
      class Target {
        method({ a }: { a: string }, b: string) {
          return [a, b];
        }
      }
      const target = Target.prototype;
      expect(getParameterName(target, 'method', 0)).toBeUndefined();
      expect(getParameterName(target, 'method', 1)).toBe('b');
    });

    it('should return undefined when parameter index is out of bounds', () => {
      class TestClass {
        method(a: string) {
          return a;
        }
      }

      const target = new TestClass();
      const result = getParameterName(target, 'method', 5);
      expect(result).toBeUndefined();
    });

    it('should return undefined when method does not exist', () => {
      class TestClass {
        method(a: string) {
          return a;
        }
      }

      const target = new TestClass();
      const result = getParameterName(target, 'nonExistentMethod', 0);
      expect(result).toBeUndefined();
    });

    it('should return undefined when method is not a function', () => {
      class TestClass {
        property = 'not a function';

        method(a: string) {
          return a;
        }
      }

      const target = new TestClass();
      const result = getParameterName(target, 'property', 0);
      expect(result).toBeUndefined();
    });

    it('should return undefined when automatic extraction fails', () => {
      class TestClass {
        // Create a method that throws when toString is called
        method: any;

        constructor() {
          this.method = () => {};
          this.method.toString = () => {
            throw new Error('Parsing error');
          };
        }
      }

      const target = new TestClass();
      const result = getParameterName(target, 'method', 0);
      expect(result).toBeUndefined();
    });

    it('should handle parameter with colon', () => {
      // Create a mock function that simulates having type annotations
      const mockObj: any = {
        testFunc: function (userId: string, options: object) {
          return { userId, options };
        },
      };
      // Override toString to simulate parameter with type annotation
      mockObj.testFunc.toString = () =>
        'function testFunc(userId: string, options: object)';

      // Should extract parameter name before colon
      const paramName = getParameterName(mockObj, 'testFunc', 0);
      expect(paramName).toBe('userId');
    });

    it('should return undefined when getParameterName fails', () => {
      // Create a scenario where parameter name extraction fails
      const result = getParameterName({} as any, 'nonexistent', 0);
      expect(result).toBeUndefined();
    });
  });
});
