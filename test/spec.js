import { describe, it, beforeEach, mock } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import mime from "mime";
import inline, { html, css } from "../src/inline.js";
import util from "../src/util.js";

// Serve remote URLs from test/cases instead of the network. Fixtures point at
// this repo's old name on raw.githubusercontent.com, and the "(http mocking)"
// tests use example.com. Anything else is a 404.
var remoteFixtures = [
    /^https:\/\/raw\.githubusercontent\.com\/jrit\/html-resource-inline\/[^/]+\/test\/cases\/(.+)$/,
    /^http:\/\/example\.com\/(.+)$/
];

mock.method( globalThis, "fetch", async function( uri )
{
    var file = remoteFixtures
        .map( function( re ) { return re.exec( uri.replace( /\?.*/, "" ) ); } )
        .filter( Boolean )
        .map( function( match ) { return "test/cases/" + match[ 1 ]; } )[ 0 ];

    if( !file || !fs.existsSync( file ) )
    {
        return new Response( null, { status: 404 } );
    }

    return new Response( fs.readFileSync( file ), {
        status: 200,
        headers: { "Content-Type": mime.getType( file ) || "application/octet-stream" }
    } );
} );

beforeEach( function()
{
    globalThis.fetch.mock.resetCalls();
} );

function normalize( contents )
{
    return process.platform === "win32" ? contents.replace( /\r\n/g, "\n" ) : contents;
}

function readFile( file )
{
    return normalize( fs.readFileSync( file, "utf8" ) );
}

function diff( actual, expected )
{
    if( actual === expected )
    {
        return;
    }

    actual = actual.split( "\n" );
    expected = expected.split( "\n" );

    expected.forEach( function( line, i )
    {
        if( !line.length && i === expected.length - 1 )
        {
            return;
        }
        var other = actual[ i ];
        if( line === other )
        {
            console.error( "%d| %j", i + 1, line );
        }
        else
        {
            console.error( "\x1b[31m%d| %j%s | %j\x1b[0m", i + 1, line, "", other );
        }
    } );
}

function testEquality( err, result, expected, done )
{
    result = normalize( result );
    diff( result, expected );
    assert( !err );
    assert.equal( result, expected );
    done();
}

describe( "exports", () =>
{
    it( "should have the same methods as named and default exports", () =>
    {
        assert.deepEqual( inline, { html, css } );
    } );
} );

describe( "html", function()
{
    describe( "links", function()
    {
        it( "should inline local links", function( t, done )
        {
            var expected = readFile( "test/cases/css_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline remote links", function( t, done )
        {
            var expected = readFile( "test/cases/css-remote_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-remote.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should keep data: uris as-is", function( t, done )
        {
            var expected = readFile( "test/cases/data-uri.html" );

            inline.html( {
                    fileContent: expected,
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline remote links with no protocol", function( t, done )
        {
            var expected = readFile( "test/cases/css-remote-no-protocol_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-remote-no-protocol.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline remote links relative to a url", function( t, done )
        {
            var expected = readFile( "test/cases/css-remote-relative-to-url_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-remote-relative-to-url.html" ),
                    relativeTo: "https://raw.githubusercontent.com/jrit/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline local and remote multiline links", function( t, done )
        {
            var expected = readFile( "test/cases/css-multiline_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-multiline.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should transform links", function( t, done )
        {
            var expected = readFile( "test/cases/css-transform_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-transform.html" ),
                    relativeTo: "test/cases/",
                    linkTransform: function( content, done )
                    {
                        done( null, "/*inserted*/\n" + content );
                    }
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should rebase inline local links relative to", function( t, done )
        {
            var expected = readFile( "test/cases/css-rebase_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/css-rebase.html" ),
                    relativeTo: "test/cases/",
                    rebaseRelativeTo: "test/cases/assets/fonts"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

    } );

    describe( "scripts", function()
    {
        it( "should inline scripts", function( t, done )
        {
            var expected = readFile( "test/cases/script_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/script.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline multiline scripts", function( t, done )
        {
            var expected = readFile( "test/cases/script-multiline_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/script-multiline.html" ),
                    relativeTo: "test/cases/"
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should transform scripts", function( t, done )
        {
            var expected = readFile( "test/cases/script-transform_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/script-transform.html" ),
                    relativeTo: "test/cases/",
                    scriptTransform: function( content, done )
                    {
                        done( null, content );
                    }
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );
    } );

    describe( "images", function()
    {
        it( "should inline local images", function( t, done )
        {
            var expected = readFile( "test/cases/img_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/img.html" ),
                    relativeTo: "test/cases/",
                    images: true
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline remote images", function( t, done )
        {
            var expected = readFile( "test/cases/img-remote_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/img-remote.html" ),
                    relativeTo: "test/cases/",
                    images: true
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should inline images in one line", function( t, done )
        {
            var expected = readFile( "test/cases/img-singleline_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/img-singleline.html" ),
                    relativeTo: "test/cases/",
                    images: true
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should include based on size", function( t, done )
        {
            var expected = readFile( "test/cases/img-opt-out_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/img-opt-out.html" ),
                    relativeTo: "test/cases/",
                    images: 8
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should exclude based on size", function( t, done )
        {
            var expected = readFile( "test/cases/img-too-large_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/img-too-large.html" ),
                    relativeTo: "test/cases/",
                    images: 0.1
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );
    } );

    describe( "svgs", function()
    {
        it( "should inline local svgs", function( t, done )
        {
            var expected = readFile( "test/cases/svg/svg_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/svg/svg.html" ),
                    relativeTo: "test/cases/",
                    svgs: true
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should include based on size", function( t, done )
        {
            var expected = readFile( "test/cases/svg/svg-opt-out_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/svg/svg-opt-out.html" ),
                    relativeTo: "test/cases/",
                    svgs: 8
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );

        it( "should exclude based on size", function( t, done )
        {
            var expected = readFile( "test/cases/svg/svg-too-large_out.html" );

            inline.html( {
                    fileContent: readFile( "test/cases/svg/svg-too-large.html" ),
                    relativeTo: "test/cases/",
                    svgs: 0.1
                },
                function( err, result )
                {
                    testEquality( err, result, expected, done );
                }
            );
        } );
    } );

    it( "should inline based on inlineAttribute", function( t, done )
    {
        var expected = readFile( "test/cases/img-opt-in_out.html" );

        inline.html( {
                fileContent: readFile( "test/cases/img-opt-in.html" ),
                relativeTo: "test/cases/",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, expected, done );
            }
        );
    } );

    it( "should exclude based on inlineAttribute", function( t, done )
    {
        var expected = readFile( "test/cases/img-opt-out_out.html" );

        inline.html( {
                fileContent: readFile( "test/cases/img-opt-out.html" ),
                relativeTo: "test/cases/",
                images: true
            },
            function( err, result )
            {
                testEquality( err, result, expected, done );
            }
        );
    } );

    it( "should pass HTTP errors up through callbacks when strict", function( t, done )
    {
        inline.html( {
                fileContent: readFile( "test/cases/404.html" ),
                relativeTo: "test/cases/",
                strict: true
            },
            function( err, result )
            {
                assert.equal( err.message, "https://raw.githubusercontent.com/not-a-file.css returned http 404" );
                assert.equal( globalThis.fetch.mock.callCount(), 1 );
                done();
            }
        );
    } );

    it( "should pass missing file errors up through callbacks when strict", function( t, done )
    {
        var expected = readFile( "test/cases/missing-file.html" );

        inline.html( {
                fileContent: readFile( "test/cases/missing-file.html" ),
                relativeTo: "test/cases/",
                strict: true
            },
            function( err, result )
            {
                assert.equal( result, expected );
                assert.equal( !!err, true );
                done();
            }
        );
    } );

    it( "should console.warn HTTP errors when not strict", function( t, done )
    {
        var expected = readFile( "test/cases/404.html" );

        inline.html( {
                fileContent: readFile( "test/cases/404.html" ),
                relativeTo: "test/cases/"
            },
            function( err, result )
            {
                assert.equal( result, expected );
                assert.equal( !!err, false );
                done();
            }
        );
    } );

    it( "should console.warn missing file errors when not strict", function( t, done )
    {
        inline.html( {
                fileContent: readFile( "test/cases/missing-file.html" ),
                relativeTo: "test/cases/"
            },
            function( err, result )
            {
                assert.equal( !!err, false );
                done();
            }
        );
    } );

    [ false, true ].forEach( ( silent ) =>
    {
        it( `should ${ silent ? "not " : "" }log warnings when silent is ${ silent }`, async ( t ) =>
        {
            const warn = t.mock.method( console, "warn", () => {} );
            const fileContent = '<img src="missing.png"><script src="http://example.com/missing.js"></script>';

            const { content } = await html( { fileContent, silent } );
            await css( { fileContent: "a{background:url(missing.png)}", silent } );

            assert.equal( content, fileContent );
            assert.equal( warn.mock.callCount(), silent ? 0 : 3 );
        } );
    } );

    it( "should return errors when both strict and silent are on", async () =>
    {
        await assert.rejects( html( { fileContent: '<img src="missing.png">', strict: true, silent: true } ), { code: "ENOENT" } );
    } );

    it( "should properly escape regex vars before calling replace()", function( t, done )
    {
        inline.html( {
                fileContent: readFile( "test/cases/script-regex-escape.html" ),
                relativeTo: "test/cases/"
            },
            function( err, result )
            {
                assert.equal( result.indexOf( "$&" ) > -1, true );
                done();
            }
        );
    } );

    describe( "(http mocking)", function()
    {
        var baseUrl = "http://example.com/";

        it( "should not try to inline empty links", function( t, done )
        {
            const content = '<link href="" rel="stylesheet" />';

            inline.html( {
                    fileContent: content,
                    strict: false,
                    relativeTo: baseUrl
                },
                function( err, result )
                {
                    testEquality( err, result, content, done );
                }
            );
        } );

        it( "should not try to inline a link that starts with #", function( t, done )
        {
            const content = '<link href="#" rel="stylesheet" /><link href="#aaa" rel="stylesheet" />'
              + '<img src="#" /><img src="#aaa" />'
              + '<a href="#" /><a href="#aaa" />';

            inline.html( {
                    fileContent: content,
                    strict: true
                },
                function( err, result )
                {
                    testEquality( err, result, content, done );
                }
            );
        } );

        it( "should use the base url (relativeTo) to resolve image URLs", function( t, done )
        {
            var expected = readFile( "test/cases/img_out.html" );
            inline.html( {
                fileContent: readFile( "test/cases/img.html" ),
                relativeTo: baseUrl,
                images: true
            }, function( err, result )
            {
                testEquality( err, result, expected, done );
            } );
        } );

        it( "should unescape HTML entities when extracting URLs from attributes", function( t, done )
        {
            inline.html( {
                fileContent: "<img src=\"assets/icon.png?a=b&amp;c='d'\" /><img src=\"assets/icon.png?a=b&amp;c='d'&amp;&amp;\">",
                relativeTo: baseUrl,
                images: true
            }, function( err )
            {
                var uris = globalThis.fetch.mock.calls.map( function( call ) { return call.arguments[ 0 ]; } );
                assert.equal( uris.length, 2 );
                uris.forEach( function( uri ) { assert( !/&\w+;/.test( uri ), uri ); } );
                done( err );
            } );
        } );

        it( "should understand the spaces to the sides of = when parsing attributes", function( t, done )
        {
            inline.html( {
                fileContent: "<img src = \"assets/icon.png\">" +
                    "<script src =\"assets/export.js\"></script>" +
                    "<script src =\n\"assets/export.js?foo=1\"></script>" +
                    "<link href=  \"assets/simple.css\" rel=\"stylesheet\"/>",
                relativeTo: baseUrl,
                scripts: true,
                links: true,
                images: true
            }, function()
            {
                assert.equal( globalThis.fetch.mock.callCount(), 4 );
                done();
            } );
        } );

        it( "should apply the requestResource option", function( t, done )
        {
            var uris = []
            inline.html( {
                fileContent: "<img src=\"assets/icon.png\"><img src=\"assets/icon.png?a=1\">",
                relativeTo: baseUrl,
                scripts: true,
                links: true,
                images: true,
                requestResource: function( options, callback )
                {
                    uris.push( options.uri )
                    callback( null, "image" )
                }
            }, function()
            {
                assert.equal( uris.length, 2 );
                assert.equal( uris[0], "http://example.com/assets/icon.png" );
                assert.equal( uris[1], "http://example.com/assets/icon.png?a=1" );
                done()
            } );
        } );

        it( "should load each resource only once", ( t, done ) =>
        {
            const uris = [];
            inline.html( {
                fileContent: '<link href="a.css" rel="stylesheet"><link href="b.css" rel="stylesheet"><img src="a.png"><img src="a.png">',
                relativeTo: baseUrl,
                requestResource: ( { uri }, callback ) =>
                {
                    uris.push( uri );
                    callback( null, uri.endsWith( ".css" ) ? "a{background:url(a.png)}" : "data:image/png;base64,AAAA" );
                }
            }, ( err, result ) =>
            {
                assert.deepEqual( uris.sort(), [ "a.css", "a.png", "b.css" ].map( ( file ) => baseUrl + file ) );
                assert.equal( result.split( "data:image/png;base64,AAAA" ).length, 5 );
                done( err );
            } );
        } );
    } );

    describe( "tag matching", () =>
    {
        const options = {
            relativeTo: "http://example.com/",
            requestResource: ( { uri }, callback ) => callback( null, uri.endsWith( ".svg" ) ? '<svg><g id="a"><path d="M0"/></g></svg>' : "data:x" )
        };

        const cases = {
            "should keep content between a tag without a url and the next one": [
                '<img alt="x"><p>text</p><img src="a.png">',
                '<img alt="x"><p>text</p><img src="data:x" />'
            ],
            "should keep content between a <use> in the same document and an external one": [
                '<use xlink:href="#a"/><p>text</p><use xlink:href="a.svg#a"/>',
                '<use xlink:href="#a"/><p>text</p><path d="M0"></path>'
            ],
            "should support > in attribute values": [
                '<img src="a.png" alt="a > b">',
                '<img alt="a > b" src="data:x" />'
            ],
            "should leave tags that are never closed as they are": [
                '<img src="a.png" <p>text</p><script src="a.js">',
                '<img src="a.png" <p>text</p><script src="a.js">'
            ],
            "should replace a script with a tag in its body once": [
                '<script src="a.js"><img src="a.png"></script>',
                '<script>\ndata:x\n</script>'
            ],
            "should inline images inside scripts without src": [
                '<script type="text/template"><img src="a.png"></script>',
                '<script type="text/template"><img src="data:x" /></script>'
            ],
            "should not use data-src or data-href as the url": [
                '<img data-src="b.svg" src="a.png"><script data-src="b.svg" src="a.js"></script><link data-href="b.svg" href="a.css" rel="stylesheet">',
                '<img data-src="b.svg" src="data:x" /><script data-src="b.svg">\ndata:x\n</script><style data-href="b.svg">\ndata:x\n</style>'
            ],
            "should leave tags with only data-src or data-href as they are": [
                '<img data-src="a.png"><script data-src="a.js"></script><link data-href="a.css" rel="stylesheet">',
                '<img data-src="a.png"><script data-src="a.js"></script><link data-href="a.css" rel="stylesheet">'
            ],
            "should support attributes without a space between them": [
                '<img alt="x"src="a.png">',
                '<img alt="x" src="data:x" />'
            ],
            "should keep script types that aren't JavaScript": [
                '<script type="module" src="a.js"></script><script src="a.hbs" type="text/x-handlebars-template" id="a"></script>',
                '<script type="module">\ndata:x\n</script><script type="text/x-handlebars-template" id="a">\ndata:x\n</script>'
            ],
            "should remove JavaScript script types": [
                '<script type="text/javascript" src="a.js"></script><script type=\'application/x-javascript\' src="a.js"></script><script type="" src="a.js"></script>',
                "<script>\ndata:x\n</script>".repeat( 3 )
            ],
            "should remove attributes with spaces around =": [
                '<img src = "a.png" alt = "x"><script type = "text/javascript" src\n=\n"a.js"></script><link rel = "stylesheet" href = \'a.css\'>',
                '<img alt = "x" src="data:x" /><script>\ndata:x\n</script><style>\ndata:x\n</style>'
            ],
            "should remove urls with quotes in them": [
                "<img src=\"it's.png\" alt=\"it's\">",
                "<img alt=\"it's\" src=\"data:x\" />"
            ]
        };

        Object.entries( cases ).forEach( ( [ name, [ fileContent, expected ] ] ) =>
        {
            it( name, ( t, done ) =>
            {
                inline.html( { ...options, fileContent }, ( err, result ) => testEquality( err, result, expected, done ) );
            } );
        } );
    } );
} );

describe( "attribute boundaries", () =>
{
    const resources = {
        "a.png": "data:x",
        "spaces.png": "data:x, onerror=alert(1) y",
        "comment.png": "data:image/png--><img onerror=alert(1)>;base64,AAAA",
        "a.js": "var a;",
        "ends.js": "'</script ></SCRIPT/></script\n>'",
        "comment.js": "a-->b",
        "a.css": "a{}"
    };

    const run = async ( fileContent, options ) => ( await html( {
        relativeTo: "http://example.com/",
        requestResource: ( { uri }, callback ) => callback( null, resources[ path.basename( uri ) ] ),
        fileContent,
        ...options
    } ) ).content;

    const img = '<img src="a.png">';
    const inlinedImg = '<img src="data:x" />';
    const script = '<script src="a.js"></script>';
    const inlinedScript = "<script>\nvar a;\n</script>";

    const unchanged = {
        "the inline attribute in other values": `<a name="x data-inline='b" target=" onmouseover=alert(1) y">t</a>`,
        "the ignore attribute in other values": `<a name="x data-inline-ignore='b" target=" onmouseover=alert(1) y">t</a>`,
        "the inline attribute in text": '<p title="use data-inline here">a data-inline b</p>',
        "names that only start with the inline attribute": '<p data-inline-block data-inlined="1">t</p>',
        "tags in attribute values": `<p title="<img src='spaces.png'><script src='a.js'></script><link rel='stylesheet' href='a.css'>">t</p>`,
        "tags in the attribute values of end tags": `<p>t</p title="<img src='spaces.png'>">`,
        "tags in a name": "<p <img src='spaces.png'>",
        "tags that are never closed": '<a title="<img src=\'spaces.png\'>',
        "tags after one that is never closed": `<a title="x> ${ img }`,
        "elements with a name that starts like one that can be inlined": '<img-zoom src="a.png"></img-zoom><link-card href="a.css" rel="stylesheet"></link-card>',
        "end tags": '</img src="a.png">',
        "urls without quotes": "<img src=a.png>",
        "tags with malformed attribute names": `<a b data-inline="1"=' title="' onclick=alert(1) x=">t</a>`,
        "a tag that ends with a comment": `<!--<img src="a.png" alt="--><a title=" src='" name='" onclick=alert(1) '>t</a>`,
        "a tag that ends with a <textarea>": `<textarea><img src="a.png" alt="</textarea><a title=" src='" name='" onclick=alert(1) '>t</a>`,
        "a tag that ends with a <noscript>": `<noscript><a title="</noscript><b title=" data-inline='" name='" onclick=alert(1) '>t</b>`,
        "scripts in a comment that are closed after it": '<!-- <script src="a.js"> --></script>',
        "scripts with an unfinished end tag in a comment": '<!-- <script src="a.js"></script -->',
        "images that would end a comment": "<!-- <img src='comment.png'> -->",
        "scripts that would end a comment": '<!-- <script src="comment.js"></script> -->',
        "an unclosed declaration": "<!x <img src='a.png'",
        "an unclosed tag without quotes": "<a b <img src='a.png' ",
        "tags after an unclosed comment": '<!-- <a title="<img src=\'spaces.png\'>',
        "scripts with a nested script in a comment that isn't closed": '<script src="a.js"><!-- <script></script>'
    };

    Object.entries( unchanged ).forEach( ( [ name, content ] ) =>
    {
        it( `should keep ${ name }`, async () =>
        {
            assert.equal( await run( content ), content );
        } );
    } );

    const changed = {
        "should only remove the src of an image": [
            `<img src="a.png" alt="src='" title=" onerror=alert(1) "><img src="a.png" alt="src='" title='" onerror=alert(1) '>`,
            `<img alt="src='" title=" onerror=alert(1) " src="data:x" /><img alt="src='" title='" onerror=alert(1) ' src="data:x" />`
        ],
        "should only remove the inline attribute of an image": [
            `<img src="a.png" alt="x data-inline='b" title=" onerror=alert(1) y" data-inline>`,
            `<img alt="x data-inline='b" title=" onerror=alert(1) y" src="data:x" />`
        ],
        "should only remove the href and rel of a stylesheet": [
            `<link href="a.css" rel="stylesheet" title="rel='" id=" href='x">`,
            `<style title="rel='" id=" href='x">\na{}\n</style>`
        ],
        "should not use a src in another value as the url": [
            `<img alt=" src='missing.png' " src="a.png">`,
            `<img alt=" src='missing.png' " src="data:x" />`
        ],
        "should not let an attribute without a value use the url as its value": [
            '<img src="spaces.png" alt=>',
            '<img alt src="data:x, onerror=alert(1) y" />'
        ],
        "should only treat HTML white space as white space": [
            '<img src="a.png"\u00a0onerror="alert(1)">',
            '<img \u00a0onerror="alert(1)" src="data:x" />'
        ],
        "should support every kind of HTML white space": [
            '<img\tsrc="a.png"\falt=x\ndata-inline\r\nid=y\r>',
            '<img alt=x\n\r\nid=y src="data:x" />'
        ],
        "should inline tags after a < that is text": [
            `a < b <1 <<${ img }`,
            `a < b <1 <<${ inlinedImg }`
        ],
        "should keep attributes right after the tag name": [
            '<img/alt=" onerror=alert(1) " src="a.png">',
            '<img alt=" onerror=alert(1) " src="data:x" />'
        ],
        "should keep attributes of uppercase scripts": [
            '<SCRIPT TYPE="module" SRC="a.js"></SCRIPT>',
            '<script TYPE="module">\nvar a;\n</script>'
        ],
        "should remove inline attributes from any tag": [
            `<a data-inline href="x>y">1</a><b DATA-INLINE-IGNORE='1' id=z>2</b><i data-inline=yes>3</i><u a="1"data-inline b>4</u><s data-inline="1"b>5</s>`,
            `<a href="x>y">1</a><b id=z>2</b><i>3</i><u a="1" b>4</u><s b>5</s>`
        ],
        "should not join what is left of a tag into another end": [
            "<svg / data-inline><br data-inline/><!-- <a -- data-inline> --><!-- <a --! data-inline data-inline-ignore> -->",
            "<svg / ><br /><!-- <a -- > --><!-- <a --! > -->"
        ],
        "should escape every end tag in a script": [
            '<script src="ends.js"></script>',
            "<script>\n'<\\/script ><\\/SCRIPT/><\\/script\n>'\n</script>"
        ],
        "should replace a script up to an end tag with a space": [
            `<script src="a.js"></script ><a title="</script>">t</a>`,
            `${ inlinedScript }<a title="</script>">t</a>`
        ],
        "should not end a script at a nested one in a comment": [
            `<script src="a.js"><!-- <script></script> ${ img }</script>${ img }`,
            inlinedScript + inlinedImg
        ],
        "should end a script after a comment in it": [
            `<script src="a.js"><!-- <script> --></script>${ img }<script><!--></script>${ img }`,
            `${ inlinedScript }${ inlinedImg }<script><!--></script>${ inlinedImg }`
        ],
        "should inline tags in comments": [
            `${ script }<!--[if mso]>${ img }${ script }<![endif]--><!--[if !mso]><!-->${ img }<!--<![endif]-->`,
            `${ inlinedScript }<!--[if mso]>${ inlinedImg }${ inlinedScript }<![endif]--><!--[if !mso]><!-->${ inlinedImg }<!--<![endif]-->`
        ],
        "should inline tags after empty comments and other markup": [
            `<!DOCTYPE html><?xml?><!--><!---></ x>${ img }`,
            `<!DOCTYPE html><?xml?><!--><!---></ x>${ inlinedImg }`
        ],
        "should inline tags after quotes that are text": [
            `<!-- <a title=" --><script>var s = "<a title='";</script><style>/* <a title=" */</style><title><a title="</title>it's ${ img }`,
            `<!-- <a title=" --><script>var s = "<a title='";</script><style>/* <a title=" */</style><title><a title="</title>it's ${ inlinedImg }`
        ],
        "should inline images in a <noscript> with a comment": [
            `<noscript><!-- x -->${ img }</noscript>`,
            `<noscript><!-- x -->${ inlinedImg }</noscript>`
        ],
        "should read elements in SVG as markup": [
            `<svg/><svg><title>t</title><style><a title="</style><img src='spaces.png'>"/></style></svg><style><a title="</style>${ img }`,
            `<svg/><svg><title>t</title><style><a title="</style><img src='spaces.png'>"/></style></svg><style><a title="</style>${ inlinedImg }`
        ]
    };

    Object.entries( changed ).forEach( ( [ name, [ fileContent, expected ] ] ) =>
    {
        it( name, async () =>
        {
            assert.equal( await run( fileContent ), expected );
        } );
    } );

    it( "should only use real attributes to include and exclude tags", async () =>
    {
        assert.equal( await run( '<img src="a.png" alt="data-inline">', { images: false } ), '<img src="a.png" alt="data-inline">' );
        assert.equal( await run( '<img src="a.png" alt="data-inline-ignore">' ), '<img alt="data-inline-ignore" src="data:x" />' );
    } );

    it( "should reject when a transform fails", async () =>
    {
        await assert.rejects( run( script, { scriptTransform: ( content, done ) => done( new Error( "failed" ) ) } ), { message: "failed" } );
    } );

    it( "should support a pattern as the inline attribute", async () =>
    {
        assert.equal( await run( '<a data-(x) data-y y="data-y">1</a>', { inlineAttribute: "data-(?:\\(x\\)|y)" } ), '<a y="data-y">1</a>' );
    } );

    it( "should not slow down with the square of the length", { timeout: 10000 }, async () =>
    {
        const repeated = [ "<a ", '<a x="', "<!--<a b='-->", '<script src="a.js">', "<title>x</title>", "<title><textarea>", "<svg>", "<!x", "</" ];
        await Promise.all( repeated.map( ( text ) => run( text.repeat( 100000 ) + img ) ) );
        await run( `<!--${ '<script src="a.js">'.repeat( 100000 ) }-->` );
        await run( `<a ${ "data-inline ".repeat( 100000 ) }>` );
    } );
} );

describe( "css", function()
{
    it( "should inline local urls", function( t, done )
    {
        var expected = readFile( "test/cases/css_out.css" );

        inline.css( {
                fileContent: readFile( "test/cases/css.css" ),
                relativeTo: "test/cases/",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, expected, done );
            }
        );
    } );

    it( "should inline remote urls", function( t, done )
    {
        var expected = readFile( "test/cases/css-remote_out.css" );

        inline.css( {
                fileContent: readFile( "test/cases/css-remote.css" ),
                relativeTo: "test/cases/",
                images: true
            },
            function( err, result )
            {
                testEquality( err, result, expected, done );
            }
        );
    } );

    it( "should rebase local urls", function( t, done )
    {
        var expected = readFile( "test/cases/css-rebase_out.css" );

        inline.css( {
                fileContent: readFile( "test/cases/css-rebase.css" ),
                rebaseRelativeTo: "assets",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, expected, done );
            }
        );
    } );

    it( "should rebase local urls relative to a remote url", function( t, done )
    {
        inline.css( {
                fileContent: "a{background:url(../img/a.png)}b{background:url(//cdn.example.com/b.png)}",
                rebaseRelativeTo: "https://example.com/css/style.css",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, "a{background:url(\"https://example.com/img/a.png\")}b{background:url(//cdn.example.com/b.png)}", done );
            }
        );
    } );

    it( "should keep rebased urls protocol-relative", function( t, done )
    {
        inline.css( {
                fileContent: "a{background:url(../img/a.png)}",
                rebaseRelativeTo: "//example.com/css/style.css",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, "a{background:url(\"//example.com/img/a.png\")}", done );
            }
        );
    } );

    it( "should leave urls as-is when the remote url they are relative to is invalid", function( t, done )
    {
        var content = "a{background:url(img.png)}";

        inline.css( {
                fileContent: content,
                rebaseRelativeTo: "https://exa mple.com/css/",
                images: false
            },
            function( err, result )
            {
                testEquality( err, result, content, done );
            }
        );
    } );

    it( "should rebase each url only once", ( t, done ) =>
    {
        inline.css( {
            fileContent: "a{background:url(a.png)}b{background:url(css/a.png)}",
            rebaseRelativeTo: "css",
            images: false
        }, ( err, result ) =>
        {
            testEquality( err, result, 'a{background:url("css/a.png")}b{background:url("css/css/a.png")}', done );
        } );
    } );

    it( "should not inline an ignored url when it's inlined on another line", ( t, done ) =>
    {
        inline.css( {
            fileContent: "a{background:url(a.png)}\nb{background:url(a.png)} /*data-inline-ignore*/",
            relativeTo: "http://example.com/",
            requestResource: ( options, callback ) => callback( null, "data:x" )
        }, ( err, result ) =>
        {
            testEquality( err, result, 'a{background:url("data:x")}\nb{background:url(a.png)} /*data-inline-ignore*/', done );
        } );
    } );

    it( "should leave cid: urls as they are", ( t, done ) =>
    {
        const content = "a{background:url(cid:image)}";

        inline.css( { fileContent: content }, ( err, result ) => testEquality( err, result, content, done ) );
    } );

    [ "css", "http://example.com/css/style.css" ].forEach( ( rebaseRelativeTo ) =>
    {
        it( `should leave url(#id) as it is when rebasing to ${ rebaseRelativeTo }`, ( t, done ) =>
        {
            const content = "a{fill:url(#a)}b{mask:url( '#b' )}";

            inline.css( { fileContent: content, rebaseRelativeTo, strict: true }, ( err, result ) =>
            {
                assert.equal( globalThis.fetch.mock.callCount(), 0 );
                testEquality( err, result, content, done );
            } );
        } );

        it( `should leave cid: urls as they are when rebasing to ${ rebaseRelativeTo }`, ( t, done ) =>
        {
            const content = "a{background:url(cid:logo)}b{background:url('cid:logo@example.com')}";

            inline.css( { fileContent: content, rebaseRelativeTo, strict: true }, ( err, result ) =>
            {
                assert.equal( globalThis.fetch.mock.callCount(), 0 );
                testEquality( err, result, content, done );
            } );
        } );

        it( `should leave data uris as they are when rebasing to ${ rebaseRelativeTo }`, ( t, done ) =>
        {
            const content = 'a{background:url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E")}' +
                "b{background:url(data:image/png;base64,AAAA)}";

            inline.css( { fileContent: content, rebaseRelativeTo, strict: true }, ( err, result ) =>
            {
                assert.equal( globalThis.fetch.mock.callCount(), 0 );
                testEquality( err, result, content, done );
            } );
        } );
    } );

    it( "should rebase files with data and base64 in their path", ( t, done ) =>
    {
        inline.css( {
            fileContent: "a{background:url(data/base64.png)}",
            rebaseRelativeTo: "css",
            images: false
        }, ( err, result ) =>
        {
            testEquality( err, result, 'a{background:url("css/data/base64.png")}', done );
        } );
    } );
} );

describe( "escaping", () =>
{
    const inlineWith = ( method, fileContent, resources ) => new Promise( ( resolve, reject ) =>
    {
        inline[ method ]( {
            fileContent,
            relativeTo: "http://example.com/",
            requestResource: ( { uri }, callback ) => callback( null, resources[ uri.replace( "http://example.com/", "" ) ] )
        }, ( err, result ) => err ? reject( err ) : resolve( result ) );
    } );

    it( "should not let stylesheets close the <style> tag", async () =>
    {
        const result = await inlineWith( "html", '<link rel="stylesheet" href="a.css">', {
            "a.css": 'a{content:"</style>"}</STYLE ><img>'
        } );

        assert.equal( result, '<style>\na{content:"<\\/style>"}<\\/STYLE ><img>\n</style>' );
    } );

    it( "should not let data uris close the src attribute", async () =>
    {
        const result = await inlineWith( "html", '<img src="a.png">', { "a.png": 'data:x" onerror="y<b>;base64,AAAA' } );

        assert.equal( result, '<img src="data:x&quot; onerror=&quot;y&lt;b>;base64,AAAA" />' );
    } );

    it( "should not inline tags inside data uris", async () =>
    {
        const result = await inlineWith( "html", "<img src=\"a.png\"><img src='b.png'>", {
            "a.png": "data:<img src='b.png'>",
            "b.png": "data:b"
        } );

        assert.equal( result, '<img src="data:&lt;img src=\'b.png\'>" /><img src="data:b" />' );
    } );

    it( "should not let data uris close url()", async () =>
    {
        const result = await inlineWith( "css", "a{background:url(a.png)}", { "a.png": 'data:x\\");}b{c:d}' } );

        assert.equal( result, 'a{background:url("data:x\\\\\\"\\);}b{c:d}")}' );
    } );
} );

describe( "invalid remote urls", function()
{
    var content = "<img src=\"http://[invalid/a.png\" />";

    it( "should skip them when not strict", function( t, done )
    {
        inline.html( {
                fileContent: content,
                images: true,
                relativeTo: "https://example.com/"
            },
            function( err, result )
            {
                testEquality( err, result, content, done );
            }
        );
    } );

    it( "should pass the error up when strict", function( t, done )
    {
        inline.html( {
                fileContent: content,
                images: true,
                relativeTo: "https://example.com/",
                strict: true
            },
            function( err )
            {
                assert.equal( err.code, "ERR_INVALID_URL" );
                done();
            }
        );
    } );
} );

describe( "promises and files", () =>
{
    const relativeTo = "test/cases/assets";
    const resolveAll = ( ...files ) => files.map( ( file ) => path.resolve( relativeTo, file ) );

    it( "should resolve with the inlined html and files", async () =>
    {
        const { content, files } = await html( { fileContent: '<script src="export.js"></script>', relativeTo } );

        assert.match( content, /^<script>\n[\s\S]+\n<\/script>$/ );
        assert.deepEqual( files, resolveAll( "export.js" ) );
    } );

    it( "should resolve with the inlined css and files", async () =>
    {
        const { content, files } = await css( { fileContent: "a{background:url(icon.png?v=1)}", relativeTo } );

        assert.match( content, /^a\{background:url\("data:image\/png;base64,[^"]+"\)\}$/ );
        assert.deepEqual( files, resolveAll( "icon.png" ) );
    } );

    [ html, css ].forEach( ( method ) =>
    {
        const fileContent = method === html ? '<img src="missing.png">' : "a{background:url(missing.png)}";

        it( `should reject ${ method.name } errors in strict mode`, async () =>
        {
            await assert.rejects( method( { fileContent, relativeTo, strict: true } ), { code: "ENOENT" } );
        } );

        it( `should pass files to the ${ method.name } callback and not return a promise`, ( t, done ) =>
        {
            const returned = method( { fileContent: fileContent.replace( "missing", "icon" ), relativeTo }, ( err, result, files ) =>
            {
                assert.equal( err, null );
                assert.equal( typeof result, "string" );
                assert.deepEqual( files, resolveAll( "icon.png" ) );
                done();
            } );

            assert.equal( returned, undefined );
        } );
    } );

    it( "should list each file once, including those from stylesheets", async () =>
    {
        const { files } = await html( {
            fileContent: '<link rel="stylesheet" href="main.css"><img src="icon.png"><img src="./icon.png?v=2"><svg><use xlink:href="circle.svg#circle"/></svg><script src="export.js"></script>',
            relativeTo,
            linkTransform: ( content, callback ) => callback( null, "a{background:url(icon.png)}" ),
            svgs: true
        } );

        assert.deepEqual( files, resolveAll( "main.css", "icon.png", "circle.svg", "export.js" ) );
    } );

    it( "should not list files that were not inlined", async () =>
    {
        const { files } = await html( {
            fileContent: '<img src="missing.png"><img src="icon.png" data-inline-ignore><img src="data:image/png;base64,AAAA"><img src="cid:logo">' +
                '<img src="http://example.com/assets/icon.png"><script src="export.js"></script><svg><use xlink:href="circle.svg#missing"/></svg>',
            relativeTo,
            scripts: 0.001
        } );

        assert.deepEqual( files, [] );
    } );

    it( "should not list files for a remote relativeTo", async () =>
    {
        const { content, files } = await html( { fileContent: '<img src="icon.png">', relativeTo: "http://example.com/assets/" } );

        assert.match( content, /^<img src="data:image\/png/ );
        assert.deepEqual( files, [] );
    } );
} );

describe( "util", function()
{

    describe( "#resolveUrl", function()
    {
        it( "should resolve urls like url.resolve() did", function()
        {
            [
                [ "https://example.com/css/", "../img/a.png", "https://example.com/img/a.png" ],
                [ "https://example.com/css/style.css?v=1", "a.png?x=1&y=2", "https://example.com/css/a.png?x=1&y=2" ],
                [ "https://example.com/css/", "/a.png", "https://example.com/a.png" ],
                [ "https://example.com/css/", "https://other.com/a.png", "https://other.com/a.png" ],
                [ "http://example.com/css/", "//other.com/a.png", "http://other.com/a.png" ],
                [ "test/cases/", "https://other.com/a.png", "https://other.com/a.png" ],
                [ "", "//other.com/a.png", "//other.com/a.png" ],
                [ "//example.com/css/", "a.png", "//example.com/css/a.png" ],
                [ "//example.com/css/", "https://other.com/a.png", "https://other.com/a.png" ]
            ].forEach( function( testCase )
            {
                assert.equal( util.resolveUrl( testCase[ 0 ], testCase[ 1 ] ), testCase[ 2 ], testCase.join( " + " ) );
            } );
        } );

        it( "should throw for urls that can't be parsed", function()
        {
            assert.throws( function() { util.resolveUrl( "https://exa mple.com/", "a.png" ); }, { code: "ERR_INVALID_URL" } );
            assert.throws( function() { util.resolveUrl( "", "http://[invalid/a.png" ); }, { code: "ERR_INVALID_URL" } );
        } );
    } );

} );
