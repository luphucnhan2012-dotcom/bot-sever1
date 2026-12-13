// Danh sách từ cấm. Mỗi dòng 1 từ/cụm từ. Muốn thêm/bớt chỉ cần sửa trong đoạn dưới.
// Bot so khớp theo NGUYÊN TỪ (không bắt chữ nằm lẫn trong từ khác), không phân biệt hoa/thường.
const raw = `
đụ cụ
đụ tổ
đụ ông bà
đụ ông già
đụ bà già
địt ông
địt bà
địt ông già
địt bà già
địt cả họ
địt dòng họ
địt tổ tông
địt tổ tiên nhà mày
đụ tổ tông
đụ cả nhà
đụ cả họ
đụ cả lò
đụ cha nhà mày
đụ mẹ nhà mày
đụ con chó
đụ con bò
địt con chó
địt con bò
địt cụ mày
địt cha mày
địt bà mày
địt ông nội
địt bà nội
địt ông ngoại
địt bà ngoại
đụ nội
đụ ngoại
đụ ông nội
đụ bà nội
đụ ông ngoại
đụ bà ngoại
đụ bà
đụ ông
đụ cha
đụ bố
đụ má
đụ mẹ
đụ con
đụ chó
đụ lợn
đụ heo
đụ cặc
đụ lồn
đụ buồi
đụ chim
đụ cu
địt cu
địt chim
địt lồn
địt cặc
địt buồi
địt chó
địt lợn
địt heo
địt ngu
địt vào mặt
địt vào mồm
địt vào họng
địt vào mắt
địt vào tai
địt vào đầu
địt vào mõm
địt mẹ thằng
địt mẹ con
đụ má thằng
đụ má con
đụ mẹ thằng
đụ mẹ con
đm mày
dm mày
đmmay
dmmay
đcm
dcm
đkm
dkm
đkm mày
dkm may
đcm mày
dcm may
đmm
đmmmm
đmmmmmm
đmmmmm
đụmmmm
đmcs
dmcs
đcmn
dcmn
đkmn
dkmn
đcmnl
dcmnl
đmmnl
vcl thật
vcl luôn
vcl mày
vl thật
vãi l
vãi cả l
vãi c
vãi cứt
vãi đái
vãi chưởng
vãi cả đái
vãi cả cứt
vãi lúa
vãi lol
vailol
vcll
vcđ
vcd
vcc
vkl thật
vc
đéo mẹ
đéo má
đéo mày
đéo bố
đéo cha
đéo con
đéo phải
đéo có
đéo làm
đéo chơi
đéo thèm
đéo sợ
đéo ngán
đéo care
loz
lol
loll
lồn
lồnn
lồnnn
lồz
l0z
l0l
l.o.n
l-o-n
l_o_n
cặc
cặcc
cặccc
c4c
cak
kak
cac
cc
c.c
c-c
c_c
cặk
cak chó
buồi
buoi
bu0i
bưởi
chim
cu
cu chó
dái
dái chó
dái lợn
dái bò
dái heo
đít
đít lợn
đít chó
mông chó
mõm chó
mồm chó
mồm lồn
mồm cặc
mồm thối
con đĩ
đĩ chó
đĩ lợn
đĩ điếm
đĩ rách
đĩ thúi
đĩ già
đĩ non
đĩ mẹ
đĩ bố
đĩ lồn
đĩ thõa
đĩ ngựa
đĩ điên
con điếm
thằng điếm
thằng khốn
thằng chó
thằng chó đẻ
con chó đẻ
thằng súc vật
con súc vật
thằng óc chó
con óc chó
thằng ngu lồn
con ngu lồn
thằng mặt lồn
con mặt lồn
thằng ranh con
con ranh con
thằng mất dạy
con mất dạy
thằng hãm lồn
con hãm lồn
thằng rác rưởi
con rác rưởi
thằng cặn bã
đồ chó má
đồ chó chết
đồ chó ghẻ
đồ súc sinh
đồ súc vật
đồ đĩ
đồ điếm
đồ khốn
đồ khốn nạn
đồ mất dạy
đồ vô học
đồ ngu si
đồ não chó
đồ não lợn
óc bò
óc lợn
óc heo
óc trâu
óc bã đậu
não cá vàng
não tàn
não phẳng
não ngắn
ngu như lợn
ngu như chó
ngu như bò
ngu như cặc
ngu như lồn
ngu vãi lồn
ngu vcl
ngu vl
ngu lol
ngu cc
ngu đéo chịu được
phế vật
phế phẩm
rẻ rách
rác rưởi
rác chó
rác game
thằng phế
con phế
thằng ăn hại
con ăn hại
thằng vô dụng
con vô dụng
bố láo
láo chó
láo lồn
láo toét
mất nết
vô liêm sỉ
vô đạo đức
khốn khiếp
khốn nạn
khốn kiếp
chết mẹ
chết cụ
chết cha
chết bà
chết tiệt
cút mẹ
cút cha
cút đi
cút con mẹ mày
cút mẹ mày
cút xéo
biến mẹ đi
biến con mẹ mày
sủa
câm mồm
câm mõm
ngậm mồm
ngậm miệng
sủa tiếp đi
cái mõm
im mẹ mồm
im con mẹ mồm
im cái mồm
im cái mõm
fuck off
fucked
fucker
fucking hell
fuckface
fuckhead
shithead
dipshit
jackass
dickhead
dickface
dickwad
piss off
pissed
pisshead
cocksucker
dumb fuck
dumb bitch
stupid bitch
fat bitch
slut
whore
hoe
skank
twat
wanker
prick
arsehole
fucking idiot
fucking stupid
piece of shit
piece of crap
son of a bitch
motherfucking
go to hell
suck my dick
suck a dick
eat shit
kiss my ass
ass
arse
damn
goddamn
holy shit
bull shit
shut the fuck up
stfu
gtfo
fk
fck
fuk
fucc
fukc
phuck
phuk
f u c k
m f
mf
mfer
mofo
b1tch
b!tch
biatch
sh1t
sh!t
sht
a55
azz
d1ck
d!ck
c0ck
p0rn
pussy
pu55y
c u n t
c*nt
f*ck
s*it
b*tch
d*mn
đ.m
đ-m
đ_m
đ* m
đ!m
đ1m
d!m
d.m
d-m
d_m
d*mm
d1mm
d!mm
đ1t
d1t
d!t
djt
dj.t
dit.me
dit_me
dit-me
ditmemay
ditm3may
ditmẹ
ditm3
dume
đuma
đụma
đùma
đụmẹ
đụmmẹ
đmml
đmnl
clm
clmm
cllll
v.c.l
v-c-l
v_c_l
v c l
vãil
vail
vail0n
vaiz
vkl
vcl
ccmm
cmm
cmmay
cmm mày
l0n
l0nn
l0zzz
lozzz
lolz
loz me
lonn
lonnn
c4k
cu7
buoii
b.u.o.i
b-u-o-i
c.a.c
c-a-c
c_a_c
đ.i.t
d.i.t
d-i-t
d_i_t
đ.m.m
d.m.m
đ-ụ
d-u
đụ má mày
dm may
dit me may
dit bo may
dit cha may
dit cu may
dit con me may
du ma may
du me may
occho
occhoo
ngu l0n
cho de
cho chet
suc vat
suc sinh
mat lon
mat cho
con di
con diem
thang cho
thang ngu
con ngu
khon nan
mat day
vo hoc
re rach
rac ruoi
đm
dm
dmm
đmmm
đmẹ
dmẹ
đéo
deo
đếch
đách
đụ
du
địt
dit
du ma
du me
địt mẹ
dit me
địt bố
dit bo
địt cha
dit cha
địt cụ
dit cu
địt con mẹ
dit con me
địt mẹ mày
đụ mẹ mày
địt bố mày
đụ tổ tiên
đụ cả dòng họ
vl
vãi lồn
vailon
vãi cả lồn
cặ.c
lon
lồ.n
lồn má
lồn mẹ
lồn cha
buồi chó
cứt
cut
cứt chó
đĩ
di
con chó
chó má
chó chết
chó đẻ
chó ngu
chó điên
chó hoang
chó ghẻ
súc vật
súc sinh
óc chó
oc cho
não chó
ngu lồn
mặt lồn
mặt chó
mặt cặc
hãm lồn
hãm chó
mất dạy
vô học
cặn bã
thằng ngu
đồ ngu
con khốn
đồ chó đẻ
mẹ mày
má mày
bố mày
cha mày
tổ cha mày
đồ mất não
đồ óc bò
bú cu
bú cặc
liếm lồn
liếm cu
chịch
chịch nhau
địt nhau
đụ nhau
cặc chó
lồn chó
cặc mẹ
địt tổ tiên
fuck
fucking
fuck you
motherfucker
bitch
asshole
dick
cock
cunt
shit
bullshit
bastard
dumbass
wtf
go fuck yourself
f u
fck you
mthrfckr
d m
đ m
đ!t
dj me
ditme
dmmm
c ặ c
l ồ n
đmcm
dmcm
đụkm
đù má
đù mẹ
đù cha
đù bố
đù cụ
đù
đéo hiểu
đéo biết
đéo cần
đéo quan tâm
cặc gì
cái lồn
cái đéo gì
cái con mẹ
con mẹ mày
mẹ kiếp
tiên sư
tiên sư bố
tiên sư mày
khốn
đồ điên
thằng điên
con điên
đồ hãm
hãm tài
thứ rác rưởi
rẻ rúng
vô dụng
đồ phế
đần
đần độn
ngu học
ngu si
ngu đần
`;

module.exports = raw
  .split('\n')
  .map((w) => w.trim())
  .filter(Boolean);
