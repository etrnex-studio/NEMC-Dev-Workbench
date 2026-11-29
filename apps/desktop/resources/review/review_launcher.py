# -*- coding: utf-8 -*-
"""工作台模拟审查的启动脚本（Python 2.7）：通用执行器，规则数据全部来自配置。

用法：python -E -B review_launcher.py <配置.json>。逐文件查语法、名字记号与导入；配置要求时在存根的临时副本上
以 errors-only 模式运行 pylint（不读任何 rc 文件、不保存结果）。结果写到配置的 output，进度行写到 stderr。
说明见 docs/architecture/review.md。
"""
from __future__ import print_function

import ast
import codecs
import imp
import io
import json
import os
import re
import shutil
import sys
import tokenize
import traceback

FS_ENCODING = sys.getfilesystemencoding() or 'mbcs'
# 名字记号前面是这些记号时不算调用：属性（x.eval）与定义的名字
NOT_CALL_PREV = ('.', 'def', 'class')
SKIP_TOKENS = (tokenize.COMMENT, tokenize.NL, tokenize.NEWLINE, tokenize.INDENT, tokenize.DEDENT)


class LauncherError(Exception):
    """配置或环境不可用，退出码 2。"""


def to_text(value):
    if isinstance(value, unicode):
        return value
    if isinstance(value, str):
        return value.decode('utf-8', 'replace')
    return unicode(value)


def to_fs(path):
    """unicode 路径换成文件系统编码；有当前代码页表示不了的字符时抛 UnicodeError。"""
    if not isinstance(path, unicode):
        return path
    encoded = path.encode(FS_ENCODING)
    if encoded.decode(FS_ENCODING) != path:
        raise UnicodeError('path')
    return encoded


def progress(done, total, current=-1):
    """一行进度：已完成数、总数与正在检查的文件在配置 files 中的下标（没有时为 -1）。"""
    print('@@progress %d %d %d' % (done, total, current), file=sys.stderr)
    sys.stderr.flush()


def syntax_of(source, filename):
    """与打包相同的 compile()；dont_inherit 避免带上本脚本的 __future__。"""
    try:
        compile(source, filename, 'exec', 0, True)
        return None
    except SyntaxError as error:
        column = (error.offset or 1) - 1
        return {'line': error.lineno or 1, 'column': max(column, 0), 'message': to_text(error.msg)}
    except (TypeError, ValueError) as error:
        return {'line': 1, 'column': 0, 'message': to_text(error)}
    except (MemoryError, RuntimeError) as error:
        # 嵌套过深时解析器抛 MemoryError（s_push: parser stack overflow），打包时的 compile() 同样失败
        return {'line': 1, 'column': 0, 'message': to_text('%s: %s' % (type(error).__name__, error))}


def names_of(source, forbidden, repeat):
    """禁用的名字（不算属性与定义的名字）与有 repeat 个以上连续相同字符的名字。"""
    pattern = re.compile(r'(.)\1{%d,}' % (repeat - 1))
    out = []
    seen = set()
    prev = None
    readline = io.BytesIO(source).readline
    for kind, token, start, _end, _line in tokenize.generate_tokens(readline):
        if kind == tokenize.NAME:
            reason = None
            if token in forbidden and prev not in NOT_CALL_PREV:
                reason = 'forbidden'
            elif pattern.search(token):
                reason = 'repeated'
            key = (token, start[0], reason)
            if reason and key not in seen:
                seen.add(key)
                out.append({'name': to_text(token), 'line': start[0], 'column': start[1],
                            'reason': reason})
        if kind not in SKIP_TOKENS:
            prev = token
    return out


def imports_of(source, filename):
    tree = compile(source, filename, 'exec', ast.PyCF_ONLY_AST, True)
    out = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                out.append({'module': to_text(alias.name), 'names': [], 'level': 0,
                            'line': node.lineno, 'column': node.col_offset})
        elif isinstance(node, ast.ImportFrom):
            out.append({'module': to_text(node.module or ''),
                        'names': [to_text(a.name) for a in node.names],
                        'level': node.level or 0, 'line': node.lineno,
                        'column': node.col_offset})
    out.sort(key=lambda item: (item['line'], item['column']))
    return out


def scan_file(path, config):
    """一个脚本；任何意外都只记为这个文件的错误，不影响其他文件。"""
    try:
        return scan_source(path, config)
    except Exception as error:  # 单个文件出错时其余文件照常检查
        traceback.print_exc()
        return {'error': to_text('%s: %s' % (type(error).__name__, error)), 'syntax': None,
                'names': [], 'imports': []}


def scan_source(path, config):
    """语法错误的文件不再做其他检查，也不交给 pylint。"""
    result = {'error': None, 'syntax': None, 'names': [], 'imports': []}
    try:
        with open(to_fs(path), 'rb') as handle:
            source = handle.read()
    except UnicodeError:
        result['error'] = u'path_encoding'
        return result
    except (IOError, OSError) as error:
        result['error'] = to_text(type(error).__name__)
        return result
    filename = path.encode('utf-8')
    result['syntax'] = syntax_of(source, filename)
    if result['syntax']:
        return result
    if source.startswith(codecs.BOM_UTF8):
        source = source[len(codecs.BOM_UTF8):]
    names = config['names']
    try:
        result['names'] = names_of(source, set(names['forbidden']), names['repeat'])
        result['imports'] = imports_of(source, filename)
    except (tokenize.TokenError, SyntaxError) as error:
        result['error'] = to_text(error)
    return result


def find_source(name):
    """只找位置，不导入：包目录或 .py 文件；找不到时按缺少存根报告。"""
    try:
        handle, pathname, description = imp.find_module(name)
    except ImportError:
        raise LauncherError('stub %s' % name)
    if handle:
        handle.close()
    if description[2] not in (imp.PKG_DIRECTORY, imp.PY_SOURCE):
        raise LauncherError('stub %s' % name)
    return pathname, description[2] == imp.PKG_DIRECTORY


def write_empty(path):
    if not os.path.exists(path):
        with open(path, 'wb'):
            pass


def ensure_package(directory):
    if not os.path.isdir(directory):
        os.makedirs(directory)
    write_empty(os.path.join(directory, '__init__.py'))


def add_modules(dest, modules):
    """补成空模块；被其他条目当作上级的建成包。"""
    packages = set(m for m in modules for other in modules if other.startswith(m + '.'))
    for module in sorted(modules):
        parts = module.split('.')
        for i in range(1, len(parts)):
            ensure_package(os.path.join(dest, *parts[:i]))
        base = os.path.join(dest, *parts)
        if module in packages:
            ensure_package(base)
        elif not os.path.isdir(base):
            write_empty(base + '.py')


def hide_modules(dest, modules):
    for module in modules:
        base = os.path.join(dest, *module.split('.'))
        if os.path.isdir(base):
            shutil.rmtree(base)
        for suffix in ('.py', '.pyc', '.pyo'):
            if os.path.isfile(base + suffix):
                os.remove(base + suffix)


def append_code(dest, appends):
    for module, code in appends.items():
        base = os.path.join(dest, *module.split('.'))
        path = os.path.join(base, '__init__.py') if os.path.isdir(base) else base + '.py'
        with open(path, 'ab') as handle:
            handle.write(b'\n' + code.encode('utf-8'))


def prepare_stubs(dest, fixes):
    """按差异表在临时副本上修正存根，返回要放到导入路径最前面的目录。"""
    ignore = shutil.ignore_patterns('*.pyc', '*.pyo')
    for name in fixes['packages']:
        source, package = find_source(name)
        if package:
            shutil.copytree(source, os.path.join(dest, name), ignore=ignore)
        else:
            shutil.copyfile(source, os.path.join(dest, name + '.py'))
    hide_modules(dest, fixes['hide'])
    add_modules(dest, fixes['add'])
    append_code(dest, fixes['append'])
    return [dest] + [os.path.join(dest, alias) for alias in fixes['aliases']]


def norm(path):
    return os.path.normcase(os.path.abspath(path))


def make_reporter(index, total):
    from pylint.interfaces import IReporter
    from pylint.reporters import BaseReporter

    class Collector(BaseReporter):
        """收集消息，每开始一个文件写一行进度。"""
        __implements__ = IReporter
        name = 'workbench'

        def __init__(self):
            BaseReporter.__init__(self, io.BytesIO())
            self.messages = []
            self.done = 0

        def handle_message(self, msg):
            at = index.get(norm(msg.abspath))
            if at is None:
                return
            self.messages.append({'file': at, 'line': msg.line, 'column': msg.column,
                                  'messageId': to_text(msg.msg_id),
                                  'symbol': to_text(msg.symbol),
                                  'message': to_text(msg.msg or '')})

        def on_set_current_module(self, module, filepath):
            if filepath:
                progress(self.done, total, index.get(norm(filepath), -1))
                self.done += 1

        def display_messages(self, layout):
            pass

        def display_reports(self, layout):
            pass

        def _display(self, layout):
            pass

    return Collector()


def unresolvable_messages(files, scans, names):
    """本地解释器自带、机审环境没有的模块：照 pylint 的形态补一条 E0401。"""
    out = []
    for at, scan in enumerate(scans):
        if at not in files:
            continue
        for item in scan['imports']:
            module = item['module']
            if item['level'] == 0 and any(module == n or module.startswith(n + '.') for n in names):
                out.append({'file': at, 'line': item['line'], 'column': item['column'],
                            'messageId': u'E0401', 'symbol': u'import-error',
                            'message': u"Unable to import '%s'" % module})
    return out


def run_pylint(config, scans, lint):
    """errors-only，关掉配置里的消息；不读 rc 文件，不运行 init-hook，不加载插件。"""
    from pylint import lint as pylint_lint
    files = {}
    for at, path in enumerate(config['files']):
        scan = scans[at]
        if scan['error'] is None and scan['syntax'] is None:
            files[at] = to_fs(path)
    stub_dir = to_fs(config['stubs'])
    roots = [to_fs(root) for root in config['roots']]
    index = dict((norm(path), at) for at, path in files.items())
    reporter = make_reporter(index, len(files))
    # 先加载全部内置插件与依赖，再追加项目与存根目录到 sys.path 末尾，防止被项目同名文件劫持
    linter = pylint_lint.PyLinter(reporter=reporter)
    linter.load_default_plugins()
    linter.disable('I')
    linter.error_mode()
    for msg_id in lint['disable']:
        linter.disable(msg_id)
    sys.path.extend(prepare_stubs(stub_dir, lint['fixes']) + roots)
    targets = [files[at] for at in sorted(files)]
    if targets:
        linter.check(targets)
    progress(len(files), len(files))
    extra = unresolvable_messages(files, scans, lint['fixes']['unresolvable'])
    return reporter.messages + extra


def versions():
    out = {'python': u'%d.%d.%d' % sys.version_info[:3], 'pylint': None, 'astroid': None}
    try:
        from pylint import __pkginfo__ as pylint_info
        from astroid import __pkginfo__ as astroid_info
        out['pylint'] = to_text(pylint_info.version)
        out['astroid'] = to_text(astroid_info.version)
    except ImportError:
        pass
    return out


def lint_result(config, scans):
    lint = config.get('pylint')
    if not lint:
        return {'state': 'skipped', 'error': None, 'messages': []}
    try:
        return {'state': 'ran', 'error': None, 'messages': run_pylint(config, scans, lint)}
    except Exception as error:  # pylint 或存根出错时保留其余结果
        traceback.print_exc()
        return {'state': 'failed', 'error': to_text('%s: %s' % (type(error).__name__, error)),
                'messages': []}


def main(argv):
    if len(argv) != 2:
        raise LauncherError('usage')
    with io.open(argv[1], 'rb') as handle:
        config = json.load(handle)
    result = versions()
    scans = [scan_file(path, config) for path in config['files']]
    result['files'] = scans
    result['lint'] = lint_result(config, scans)
    with open(to_fs(config['output']), 'wb') as handle:
        json.dump(result, handle)
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main(sys.argv))
    except LauncherError as failure:
        print('launcher: %s' % failure, file=sys.stderr)
        sys.exit(2)
    except Exception:  # 读不了配置或写不出结果；由主进程按脚本检查失败处理
        traceback.print_exc()
        sys.exit(3)
