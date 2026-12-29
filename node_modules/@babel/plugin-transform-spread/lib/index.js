"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.default = void 0;
var _helperPluginUtils = require("@babel/helper-plugin-utils");
var _helperSkipTransparentExpressionWrappers = require("@babel/helper-skip-transparent-expression-wrappers");
var _core = require("@babel/core");
var _default = exports.default = (0, _helperPluginUtils.declare)((api, options) => {
  var _api$assumption, _options$allowArrayLi;
  api.assertVersion(7);
  const iterableIsArray = (_api$assumption = api.assumption("iterableIsArray")) != null ? _api$assumption : options.loose;
  const arrayLikeIsIterable = (_options$allowArrayLi = options.allowArrayLike) != null ? _options$allowArrayLi : api.assumption("arrayLikeIsIterable");
  function mayHaveHoles(init) {
    if (_core.types.isArrayExpression(init)) return init.elements.includes(null);
    return (_core.types.isCallExpression(init) || _core.types.isNewExpression(init)) && _core.types.isIdentifier(init.callee, {
      name: "Array"
    }) && init.arguments.length === 1;
  }
  function isWrittenThrough(ref) {
    const member = ref.parentPath;
    if (!(member != null && member.isMemberExpression({
      object: ref.node
    }))) return false;
    if (!member.node.computed && !_core.types.isIdentifier(member.node.property, {
      name: "length"
    })) {
      return false;
    }
    const {
      parent
    } = member;
    return !_core.types.isReferenced(member.node, parent, member.parentPath.parent) || _core.types.isUpdateExpression(parent) || _core.types.isUnaryExpression(parent, {
      operator: "delete"
    }) || _core.types.isForXStatement(parent, {
      left: member.node
    });
  }
  function isConstantArray(node, scope) {
    if (!_core.types.isIdentifier(node)) return false;
    const binding = scope.getBinding(node.name);
    return Boolean((binding == null ? void 0 : binding.constant) && binding.path.isGenericType("Array"));
  }
  const buildRestLoop = _core.template.statement(`
    for (var LEN = arguments.length, ARRAY = new Array(ARRAY_LEN), KEY = START;
         KEY < LEN;
         KEY++) {
      ARRAY[ARRAY_KEY] = arguments[KEY];
    }
  `);
  function isRestLoop(loop, array) {
    if (!_core.types.isForStatement(loop) || !_core.types.isVariableDeclaration(loop.init)) {
      return false;
    }
    const [len, arr, key] = loop.init.declarations;
    if ((arr == null ? void 0 : arr.id) !== array || !_core.types.isIdentifier(len == null ? void 0 : len.id) || !_core.types.isIdentifier(key == null ? void 0 : key.id) || !_core.types.isNumericLiteral(key.init)) {
      return false;
    }
    const start = key.init;
    const LEN = len.id;
    const KEY = key.id;
    const expected = buildRestLoop({
      LEN: _core.types.cloneNode(LEN),
      ARRAY: _core.types.cloneNode(array),
      KEY: _core.types.cloneNode(KEY),
      START: _core.types.cloneNode(start),
      ARRAY_LEN: start.value ? _core.types.conditionalExpression(_core.types.binaryExpression(">", _core.types.cloneNode(LEN), _core.types.cloneNode(start)), _core.types.binaryExpression("-", _core.types.cloneNode(LEN), _core.types.cloneNode(start)), _core.types.numericLiteral(0)) : _core.types.cloneNode(LEN),
      ARRAY_KEY: start.value ? _core.types.binaryExpression("-", _core.types.cloneNode(KEY), _core.types.cloneNode(start)) : _core.types.cloneNode(KEY)
    });
    return _core.types.isNodesEquivalent(loop, expected);
  }
  function isDenseConstantArray(node, scope) {
    var _binding$path$parentP;
    if (!isConstantArray(node, scope)) return false;
    const binding = scope.getBinding(node.name);
    const loop = (_binding$path$parentP = binding.path.parentPath) == null ? void 0 : _binding$path$parentP.parentPath;
    if (loop && isRestLoop(loop.node, binding.identifier)) {
      return binding.referencePaths.every(ref => loop.isAncestor(ref) || !isWrittenThrough(ref));
    }
    return !(binding.path.isVariableDeclarator() && mayHaveHoles(binding.path.node.init)) && !binding.referencePaths.some(isWrittenThrough);
  }
  function isPureElement(prop, scope) {
    if (prop === null) return true;
    if (_core.types.isSpreadElement(prop)) {
      const {
        argument
      } = prop;
      return Boolean(iterableIsArray && scope.isPure(argument)) || isConstantArray(argument, scope) || _core.types.isArrayExpression(argument) && scope.isPure(argument);
    }
    return scope.isPure(prop);
  }
  function getSpreadLiteral(spread, scope, hasLaterSideEffects, inArray) {
    if (iterableIsArray && !_core.types.isIdentifier(spread.argument, {
      name: "arguments"
    })) {
      if (hasLaterSideEffects && !_core.types.isArrayExpression(spread.argument)) {
        return _core.types.callExpression(_core.types.memberExpression(spread.argument, _core.types.identifier("slice")), []);
      }
      return spread.argument;
    } else {
      const node = spread.argument;
      if (inArray ? isDenseConstantArray(node, scope) : isConstantArray(node, scope)) {
        if (!hasLaterSideEffects) return node;
        return _core.types.callExpression(scope.path.hub.addHelper("toConsumableArray"), [node]);
      }
      if (_core.types.isArrayExpression(node)) {
        return node;
      }
      if (_core.types.isIdentifier(node, {
        name: "arguments"
      })) {
        return _core.template.expression.ast`
          Array.prototype.slice.call(${node})
        `;
      }
      const args = [node];
      let helperName = "toConsumableArray";
      if (arrayLikeIsIterable) {
        args.unshift(scope.path.hub.addHelper(helperName));
        helperName = "maybeArrayLike";
      }
      return _core.types.callExpression(scope.path.hub.addHelper(helperName), args);
    }
  }
  function hasSpread(nodes) {
    for (let i = 0; i < nodes.length; i++) {
      if (_core.types.isSpreadElement(nodes[i])) {
        return true;
      }
    }
    return false;
  }
  function push(_props, nodes) {
    if (!_props.length) return _props;
    nodes.push(_core.types.arrayExpression(_props));
    return [];
  }
  function build(props, scope, inArray) {
    const nodes = [];
    let _props = [];
    let lastImpureIndex = -1;
    for (let i = props.length - 1; i >= 0; i--) {
      if (!isPureElement(props[i], scope)) {
        lastImpureIndex = i;
        break;
      }
    }
    for (let i = 0; i < props.length; i++) {
      const prop = props[i];
      if (_core.types.isSpreadElement(prop)) {
        _props = push(_props, nodes);
        const spreadLiteral = getSpreadLiteral(prop, scope, i < lastImpureIndex, inArray);
        if (_core.types.isArrayExpression(spreadLiteral)) {
          spreadLiteral.elements = spreadLiteral.elements.map(el => el != null ? el : _core.types.unaryExpression("void", _core.types.numericLiteral(0)));
        }
        nodes.push(spreadLiteral);
      } else {
        _props.push(prop);
      }
    }
    push(_props, nodes);
    return nodes;
  }
  return {
    name: "transform-spread",
    visitor: {
      ArrayExpression(path) {
        const {
          node,
          scope
        } = path;
        const elements = node.elements;
        if (!hasSpread(elements)) return;
        const nodes = build(elements, scope, true);
        let first = nodes[0];
        if (nodes.length === 1 && first !== elements[0].argument) {
          path.replaceWith(first);
          return;
        }
        if (!_core.types.isArrayExpression(first)) {
          first = _core.types.arrayExpression([]);
        } else {
          nodes.shift();
        }
        path.replaceWith(_core.types.callExpression(_core.types.memberExpression(first, _core.types.identifier("concat")), nodes));
      },
      CallExpression(path) {
        const {
          node,
          scope
        } = path;
        const args = node.arguments;
        if (!hasSpread(args)) return;
        const calleePath = (0, _helperSkipTransparentExpressionWrappers.skipTransparentExprWrappers)(path.get("callee"));
        if (calleePath.isSuper()) {
          throw path.buildCodeFrameError("It's not possible to compile spread arguments in `super()` without compiling classes.\n" + "Please add '@babel/plugin-transform-classes' to your Babel configuration.");
        }
        let contextLiteral = scope.buildUndefinedNode();
        node.arguments = [];
        let nodes;
        if (args.length === 1 && _core.types.isIdentifier(args[0].argument, {
          name: "arguments"
        })) {
          nodes = [args[0].argument];
        } else {
          nodes = build(args, scope, false);
        }
        const first = nodes.shift();
        if (nodes.length) {
          node.arguments.push(_core.types.callExpression(_core.types.memberExpression(first, _core.types.identifier("concat")), nodes));
        } else {
          node.arguments.push(first);
        }
        const callee = calleePath.node;
        if (_core.types.isMemberExpression(callee)) {
          const temp = scope.maybeGenerateMemoised(callee.object);
          if (temp) {
            callee.object = _core.types.assignmentExpression("=", temp, callee.object);
            contextLiteral = temp;
          } else {
            contextLiteral = _core.types.cloneNode(callee.object);
          }
        }
        if (_core.types.isSuper(contextLiteral)) {
          contextLiteral = _core.types.thisExpression();
        }
        const isPureArg = arg => _core.types.isIdentifier(arg, {
          name: "arguments"
        }) || scope.isPure(arg);
        if (args.every(arg => _core.types.isSpreadElement(arg) ? isPureArg(arg.argument) : isPureArg(arg)) || !this.availableHelper("callSpread")) {
          node.callee = _core.types.memberExpression(node.callee, _core.types.identifier("apply"));
          node.arguments.unshift(_core.types.cloneNode(contextLiteral));
        } else {
          node.arguments.unshift(node.callee, _core.types.cloneNode(contextLiteral));
          node.callee = this.addHelper("callSpread");
        }
      },
      NewExpression(path) {
        const {
          node,
          scope
        } = path;
        if (!hasSpread(node.arguments)) return;
        const nodes = build(node.arguments, scope, false);
        const first = nodes.shift();
        let args;
        if (nodes.length) {
          args = _core.types.callExpression(_core.types.memberExpression(first, _core.types.identifier("concat")), nodes);
        } else {
          args = first;
        }
        path.replaceWith(_core.types.callExpression(path.hub.addHelper("construct"), [node.callee, args]));
      }
    }
  };
});

//# sourceMappingURL=index.js.map
