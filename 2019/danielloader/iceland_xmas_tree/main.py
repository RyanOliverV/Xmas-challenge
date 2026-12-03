from fastapi import FastAPI
from starlette.responses import HTMLResponse, JSONResponse
from PIL import Image, ImageFont, ImageDraw

app = FastAPI()


def star(n):
    start = [
        f'<span style="',
        "display: inline-block;",
        f"font-size: {n*5}px;",
        "color: gold;",
        "text-align: center;",
        f"width: 100%;",
        '">',
        "\u2605",
        "</span>",
    ]
    return "".join(start)


def branches(n):
    output = []
    for i in range(n):
        output.append(("+" * (i * 2 + 1)).center(n * 2 - 1))
    return output


def trunk(n):
    output = []
    scale_factor = (n // 3) - 2
    if scale_factor == 0:
        scale_factor = 1
    for i in range(n // 3 - 1):
        output.append(str(("|" + " " * scale_factor + "|").center(n * 2 - 1)))
    output.append(str(("|" + "_" * scale_factor + "|").center(n * 2 - 1)))
    return output


def holidaybush(n):
    output = []
    output.append(star(n))
    output.extend(branches(n))
    output.extend(trunk(n))
    return "</br>".join(output)


def headings(n, text):
    message = []
    for string in text:
        if n < 24:
            return str("\n" + (string).center(n * 2 - 1))
        output = []
        print(n // 2)
        font = ImageFont.truetype("montserrat.ttf", n // 3)  # load the font
        size = font.getsize(string)  # calc the size of text in pixels
        image = Image.new("1", size, 1)  # create a b/w image
        draw = ImageDraw.Draw(image)
        draw.text((0, 0), string, font=font)  # render the text to the bitmap

        def mapBitToChar(im, col, row):
            if im.getpixel((col, row)):
                return " "
            else:
                return "o"

        for r in range(size[1]):
            x = "".join([mapBitToChar(image, c, r) for c in range(size[0])])
            output.append(x)
        asciiart = "\n".join(output)
        message.append(asciiart)
    return "\n".join(message)


def wrapper(n, tree, text):
    body = [
        '<body style="margin: 0;">',
        '<div style="',
        "display: flex;",
        "justify-content: center;",
        "align-items: center;",
        '">',
        '<pre style="',
        f"width: 100%;",
        "text-align: center;",
        '">',
        tree,
        text,
        "</pre>",
        "</div>"
        "</body>",
    ]
    return "\n".join(body)


@app.get("/tree/{tree_size}", response_class=HTMLResponse)
def return_tree(tree_size: int, message: str = "Merry Xmas"):
    if len(message) > 32:
        return JSONResponse(status_code=200, content={"Error": "Message too long"})
    if tree_size < 6:
        return JSONResponse(status_code=200, content={"Error": "Tree too small"})
    if tree_size < 1024:
        return wrapper(
            tree_size, holidaybush(tree_size), headings(tree_size, [message])
        )
    else:
        return JSONResponse(status_code=500, content={"Error": "Tree too large"})
