"""Optional offline QR decoder for the real projector screenshot. Pillow + libzbar."""
import ctypes as C
import ctypes.util
import sys
from PIL import Image

z=C.CDLL(ctypes.util.find_library("zbar") or "libzbar.so.0")
def fun(name,result,*args):
    f=getattr(z,name)
    f.restype=result
    f.argtypes=args
    return f
p=C.c_void_p
scanner_create=fun("zbar_image_scanner_create",p)
scanner_destroy=fun("zbar_image_scanner_destroy",None,p)
configure=fun("zbar_image_scanner_set_config",C.c_int,p,C.c_int,C.c_int,C.c_int)
image_create=fun("zbar_image_create",p)
image_destroy=fun("zbar_image_destroy",None,p)
set_format=fun("zbar_image_set_format",None,p,C.c_ulong)
set_size=fun("zbar_image_set_size",None,p,C.c_uint,C.c_uint)
set_data=fun("zbar_image_set_data",None,p,p,C.c_ulong,p)
scan=fun("zbar_scan_image",C.c_int,p,p)
first=fun("zbar_image_first_symbol",p,p)
value=fun("zbar_symbol_get_data",C.c_char_p,p)
image=Image.open(sys.argv[1]).convert('L')
# Add a white quiet margin if the real SVG screenshot terminated at its viewBox.
padded=Image.new('L',(image.width+36,image.height+36),255);padded.paste(image,(18,18))
pixels=C.create_string_buffer(padded.tobytes())
s,i=scanner_create(),image_create()
try:
    assert s and i
    assert configure(s,0,0,0)==0 and configure(s,64,0,1)==0 # only QR
    set_format(i,int.from_bytes(b'Y800','little'));set_size(i,*padded.size)
    set_data(i,C.cast(pixels,p),padded.width*padded.height,None)
    if scan(s,i)!=1: raise ValueError('Expected exactly one QR code in the projected screenshot')
    print(value(first(i)).decode('utf-8'))
finally:
    image_destroy(i);scanner_destroy(s)
