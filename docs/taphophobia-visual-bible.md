# «Тафофобия» — визуальная библия для Qwen 3.0

Источник: [games/taphophobia/story.yaml](../games/taphophobia/story.yaml) и оригинальный текст Алисы Глебовой.

В игре **54 диалоговые сцены**, **20 говорящих персонажей/голосов**, плюс игрок **ВЫ** и рассказчик **РАССКАЗ**. Диалоговых задников в данных пока нет, поэтому ниже собраны **10 основных задников + 1 вариант + закадровые варианты**, которые покрывают все 54 сцены.

## Как читать описания

- **[ТЕКСТ]** — то, что прямо сказано в книге.
- **[РЕКОНСТРУКЦИЯ]** — минимальная внешность, которую придётся добавить для генерации: в тексте этих деталей нет.
- Внешность большинства персонажей в книге почти не описана. Не выдавайте реконструкцию за канон.
- Общий стиль игры — строго чёрно-белая гравюра. Промпты ниже написаны на английском, так как английский обычно стабильнее для генераторов изображений. Если Qwen 3.0 плохо держит кириллицу — просите эмблемы/надписи без букв, а текст добавляйте в редакторе.

### Общий стиль для фонов

```text
monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching and ink shading, high contrast, aged paper texture, atmospheric, cinematic 16:9 wide background, no readable text, no watermark, no color, no modern UI, no ornate frame
```

### Общий стиль для персонажей

```text
monochrome black-and-white gothic engraving character portrait, 19th-century book illustration, fine crosshatching, ink shading, realistic proportions, full-body or knee-up, plain dark background, consistent character design, no readable text, no watermark, no color
```

### Общий негативный промпт

```text
color, sepia, amber, golden glow, neon, modern UI, anime, 3D render, plastic skin, cartoon, text, letters, captions, watermark, logo, ornate frame, extra fingers, deformed hands, low resolution, blurry
```

---

# 1. Персонажи

## 1.1 ВЫ — главный герой

**Роль:** мужчина, 33 года. От первого лица; играет почти во всех сценах. Говорит в 27 диалоговых сценах.

**Описание**

- **[ТЕКСТ]** «молодой человек», «уставший», «печален и задумчив»; на днях исполнилось **33 года**; недавно умер отец; бросила девушка; едет в загородный бар; позже оказывается в гробу; на ноге ранение, руки связаны; носит **старенький истрёпанный ремень**; в финале розыгрыша его одевают в **тёплую куртку**.
- **[РЕКОНСТРУКЦИЯ]** обычный русский мужчина 30–35 лет, худощавый или среднего сложения, усталое лицо, короткие тёмные волосы, лёгкая щетина; тёмная повседневная куртка, рубашка, джинсы, старый ремень. В сценах в гробу — рубашка/куртка в грязи и крови, рана на ноге. Без «героической» внешности: скорее уставший обычный человек.

**Промпт Qwen 3.0**

```text
A 33-year-old ordinary Russian man, tired and melancholic, short dark hair, light stubble, lean build, wearing a worn dark casual jacket, a wrinkled shirt, jeans, and an old leather belt. Exhausted, frightened, but ordinary rather than heroic. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, knee-up portrait, plain black background, no text, no watermark, no color.
```

## 1.2 БАЙКЕР

**Роль:** пьяный байкер, владелец упавшего мотоцикла. 5 реплик в сценах: `p36`, `p56`, `p73`, `p138`, `p213`.

**Описание**

- **[ТЕКСТ]** «здоровый пьяный байкер в куртке-косухе»; «мужчина в кожаной куртке»; подходит со стороны бара; угрожающе подходит, надевая на руку **кастет**; на спине нашивка с надписью **«Хорьки — короли дороги»**; требует «сотку» за упавший байк; бьёт ножом в живот в сцене `p213`.
- **[РЕКОНСТРУКЦИЯ]** крупный, плотный, драчливый мужчина 35–45 лет, короткая стрижка или бритая голова, грубое лицо, щетина; кожаная байкерская куртка, футболка, тёмные джинсы, тяжёлые ботинки; на руке кастет; на спине большая нашивка/эмблема (буквы лучше не генерировать).

**Промпт Qwen 3.0**

```text
A large, strong, drunk Russian biker in his late thirties, aggressive and confrontational, short cropped hair, rough stubbled face, wearing a black leather biker jacket, dark T-shirt, jeans and heavy boots, brass knuckles on one hand. On the back of his jacket is a large biker club patch with an emblem, no readable lettering. Night parking lot, menacing posture. Monochrome black-and-white gothic engraving, fine crosshatching, 19th-century book illustration, full-body, realistic, no text, no watermark, no color.
```

## 1.3 ДРУГ

**Роль:** один из друзей героя в баре; позже один из организаторов «кладбищенского» розыгрыша. 12 реплик в сценах: `p45`, `p91`, `p218`, `p220`, `p264`.

**Описание**

- **[ТЕКСТ]** в баре — один из друзей, который первым увидел героя и поднял руку; в `p218` — «человек в капюшоне, с книгой в руках», который снимает капюшон и оказывается другом; в `p45`/`p220` участвует в розыгрыше с подарком; в `p264` смеётся над историей про психотерапевта.
- **[РЕКОНСТРУКЦИЯ]** мужчина примерно 30–35 лет, обычная повседневная одежда: свитер/рубашка, тёмные брюки или джинсы; в сцене розыгрыша — чёрный плащ с капюшоном и книга в руках; живое, насмешливое лицо, лёгкая щетина, короткие волосы. Без внешности «злодея» — это друг, который подшучивает.

**Промпт Qwen 3.0**

```text
A Russian man in his early thirties, a close friend of the protagonist, casual sweater and dark trousers, short hair, light stubble, friendly mischievous expression. Variant: wearing a black hooded robe and holding an old book in the cemetery prank scene. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, dark background, no text, no watermark, no color.
```

## 1.4 ВТОРОЙ ДРУГ

**Роль:** второй друг в баре и в розыгрыше. 3 реплики в сценах: `p218`, `p220`, `p264`.

**Описание**

- **[ТЕКСТ]** в `p218` вторая фигура в капюшоне, которая сбрасывает накидку и «с трудом сдерживает смех»; в `p220` объясняет двойной смысл подарка; в `p264` смеётся и хлопает по плечу. Внешность не описана.
- **[РЕКОНСТРУКЦИЯ]** мужчина 30–35 лет, чуть крупнее или шумнее первого друга; короткие волосы, щетина; повседневная рубашка/свитер; в розыгрыше — чёрный плащ с капюшоном; весёлое, сдерживающее смех лицо.

**Промпт Qwen 3.0**

```text
A Russian man in his early thirties, the second close friend of the protagonist, casual shirt or sweater, short hair, stubble, broad build, barely holding back laughter. Variant: black hooded robe in the cemetery prank. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, dark background, no text, no watermark, no color.
```

## 1.5 БЫВШАЯ ДЕВУШКА / КЛЕО

**Роль:** бывшая девушка героя; звонит/говорит по телефону и появляется на розыгрыше. 2 реплики: `p155`, `p218`.

**Описание**

- **[ТЕКСТ]** бывшая девушка; в `p140` в записке мелькает имя **«Клео!»**; в `p218` подаёт герою бокал с игристым вином на кладбищенском розыгрыше; в `p155` по телефону кричит, что видела его в гробу. Внешность не описана.
- **[РЕКОНСТРУКЦИЯ]** женщина 28–33 лет, привлекательная, ухоженная, тёмные волосы, строгий/элегантный образ; на розыгрыше — тёмное платье или пальто, бокал в руке; по телефону — только голос. Для портрета: холодное, раздражённое выражение.

**Промпт Qwen 3.0**

```text
A Russian woman around thirty, the protagonist's ex-girlfriend, attractive and composed, dark hair, elegant dark dress or coat, holding a glass of sparkling wine, cold and irritated expression. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, dark background, no text, no watermark, no color.
```

## 1.6 ВРАЧ

**Роль:** медик на «кладбищенском» розыгрыше. 1 реплика: `p218`.

**Описание**

- **[ТЕКСТ]** «человек с медицинским чемоданчиком»; замеряет пульс, светит фонариком в глаза; спрашивает, можно ли снять датчик со спины; в тексте — «он». Возраст и лицо не описаны.
- **[РЕКОНСТРУКЦИЯ]** мужчина 40–50 лет, спокойный, профессиональный; тёмная куртка или медицинский халат поверх одежды; медицинский чемоданчик, фонарик-пенлайт, перчатки; короткие волосы, усталое лицо.

**Промпт Qwen 3.0**

```text
A Russian male medic in his forties, calm professional expression, short hair, wearing a dark jacket over a medical shirt, carrying an old medical bag and a penlight, holding a small flashlight. Cemetery prank at night, quiet and matter-of-fact. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, dark background, no text, no watermark, no color.
```

## 1.7 ПСИХОТЕРАПЕВТ

**Роль:** психотерапевт героя. 12 реплик в 6 сценах: `p47`, `p52`, `p177`, `p287`, `p291`, `p318`.

**Описание**

- **[ТЕКСТ]** женщина; в `p318` «сидит женщина, лица которой вы не видите», что-то записывает в блокнот; в `p52` «поправила свои очки»; в `p47` «устало снимает очки и задумывается»; кабинет: мягкие кресла, фотографии кладбищ на столе, запах кофе; в `p318` — сеанс гипнотерапии и транскраниальной стимуляции, герой лежит в шезлонге.
- **[РЕКОНСТРУКЦИЯ]** женщина 40–50 лет, строгая, спокойная, интеллигентная; тёмные/каштановые волосы собраны, очки в тонкой оправе, блокнот и ручка; тёмный костюм или строгая блузка; в сцене гипнотерапии — лицо в тени/полутьме, она записывает в блокнот. Без «злой» мистики: скорее усталый профессионал.

**Промпт Qwen 3.0**

```text
A Russian female psychotherapist in her forties, intelligent, calm, tired, thin-framed glasses, dark hair gathered back, strict dark blouse or suit, holding a notebook and pen. Quiet consulting room with soft armchairs, coffee cup, photographs of cemeteries on the desk. Face partly in shadow. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, no text, no watermark, no color.
```

## 1.8 ОПЕРАТОР

**Роль:** оператор службы спасения / телефона. 18 реплик в 9 сценах: `p19`, `p131`, `p135`, `p152`, `p173`, `p188`, `p260`, `p283`, `p326`.

**Описание**

- **[ТЕКСТ]** голос в трубке; в `p260` — «я не очень расслышала», в `p131`/`p326` — «поняла»; в `p173` герой обращается «женщина»; дежурный оператор; внешность не описана.
- **[РЕКОНСТРУКЦИЯ]** женщина 30–40 лет, сотрудница экстренной службы; гарнитура с микрофоном, форменная рубашка/жакет, собранные волосы, усталое, сосредоточенное лицо; современный пульт/мониторы на заднем плане. В кадре может быть только заставка call-центра.

**Промпт Qwen 3.0**

```text
A Russian female emergency call-center operator in her thirties, headset with microphone, neat uniform shirt, tired focused face, hair tied back. Modern dispatch center with monitor glow, muted and realistic. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, no readable text, no watermark, no color.
```

## 1.9 КАПИТАН

**Роль:** капитан Центра противодействия терроризму и захвату заложников. 5 реплик: `p226`, `p232`.

**Описание**

- **[ТЕКСТ]** «Капитан начинает говорить очень уверенным, твёрдым голосом»; в `p232` в трубке: «Капитан [помехи]...»; внешность не описана.
- **[РЕКОНСТРУКЦИЯ]** мужчина 40–50 лет, военный/полицейский, короткие волосы, строгое лицо, тёмная форма с погонами, наушники/телефонная трубка, уверенная поза; за ним — дежурная часть с картами/мониторами.

**Промпт Qwen 3.0**

```text
A Russian police or counter-terrorism captain in his forties, stern and confident, short hair, strong jaw, dark uniform with shoulder boards, holding a phone handset, operations room with maps and monitors behind him. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, no readable text, no watermark, no color.
```

## 1.10 ПОХОРОННЫЙ ДОМ («В тиши дубравы»)

**Роль:** голос сотрудницы похоронного дома по телефону. 2 реплики: `p18`.

**Описание**

- **[ТЕКСТ]** «Произнесли очень тихим, но таким ледяным женским голосом»; внешность не описана; телефонный голос.
- **[РЕКОНСТРУКЦИЯ]** женщина 50–60 лет, сотрудница похоронного бюро; строгая чёрная одежда, собранные волосы, холодное лицо; тёмный кабинет с гробами, венками и свечами. Лицо не обязательно показывать: это голос в трубке.

**Промпт Qwen 3.0**

```text
A Russian female funeral-home employee in her fifties, severe cold expression, black formal clothing, hair tied back, seated in a dim funeral office with coffins and wreaths in shadow. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, no text, no watermark, no color.
```

## 1.11 СОБЕСЕДНИК

**Роль:** случайный человек, ответивший на звонок. 1 реплика: `p63`.

**Описание**

- **[ТЕКСТ]** только «Здравствуйте. Я вас слушаю.»; пол, возраст, внешность не описаны.
- **[РЕКОНСТРУКЦИЯ]** обычный человек 35–50 лет, домашняя одежда, усталое/нейтральное лицо, телефонная трубка; комната с тёплым ламповым светом. Для портрета можно сделать нейтрального мужчину или женщину; в данных пол не закреплён.

**Промпт Qwen 3.0**

```text
An ordinary Russian person in their forties, neutral tired expression, casual home clothes, holding a phone handset, sitting in a dim domestic room. Ambiguous gender is acceptable. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, no text, no watermark, no color.
```

## 1.12 ГОЛОС В ТЕЛЕФОНЕ

**Роль:** неизвестный абонент, который сам звонит герою. 1 реплика: `p72`.

**Описание**

- **[ТЕКСТ]** «Наконец-то я дозвонился до вас»; говорит о пеленге сигнала и координации; пол и внешность не описаны.
- **[РЕКОНСТРУКЦИЯ]** мужчина 30–45 лет, оперативный координатор/спасатель; короткая стрижка, тёмная куртка, телефонная гарнитура; за ним — диспетчерская с картой. Лицо можно не показывать.

**Промпт Qwen 3.0**

```text
A Russian male rescue coordinator in his thirties, short hair, dark jacket, headset, tense focused expression, standing before a dim dispatch board with a map. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, no readable text, no watermark, no color.
```

## 1.13 ГОЛОСА ЗА ДВЕРЬЮ / ЛЮДИ В КАПЮШОНАХ

**Роль:** голоса за старой дверью (`p128`) и три человека в чёрных капюшонах (`p234`). В диалоге `p128` 1 реплика.

**Описание**

- **[ТЕКСТ]** в `p128` за дверью слышны голоса: «...выбрался! Телефон кто оставил?! Надо его кончать было сразу!»; в `p234` «три человека в черной одежде и в капюшонах» вбегают в помещение. Внешность не описана.
- **[РЕКОНСТРУКЦИЯ]** три мужские фигуры в чёрных плащах с глубокими капюшонами, лица в тени/не видны; тёмные перчатки, тяжёлые ботинки; один чуть выше и крупнее. В сцене `p218` в таких же капюшонах оказываются друзья — но для «голосов за дверью» лучше сделать зловещие безликие силуэты.

**Промпт Qwen 3.0**

```text
Three ominous male figures in black hooded cloaks, faces hidden in deep shadow, dark gloves, heavy boots, standing behind an old door in a dim room. One figure taller and broader than the others. Anonymous and threatening. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, full-body, no text, no watermark, no color.
```

## 1.14 ВЕДУЩИЙ

**Роль:** ведущий вечернего шоу на радио «Cool FM». 5 реплик: `p255`.

**Описание**

- **[ТЕКСТ]** «жизнерадостный голос»; ведёт вечернее шоу, Halloween-конкурс розыгрышей; «Черт побери, такого я еще не слышал!»; внешность не описана.
- **[РЕКОНСТРУКЦИЯ]** мужчина 35–45 лет, энергичный, эмоциональный; наушники, микрофон, рубашка/пиджак; студия с пультом, тёмное окно, красная лампочка «в эфире» (без букв). Живая мимика.

**Промпт Qwen 3.0**

```text
An energetic Russian male radio host in his late thirties, wearing headphones, speaking into a studio microphone, expressive smiling face, shirt and jacket, radio studio with mixing desk and dark glass. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, no readable text, no watermark, no color.
```

## 1.15 ГОСТЬ

**Роль:** первый гость в радиостудии. 1 реплика: `p255`.

**Описание**

- **[ТЕКСТ]** «у меня кровь в жилах застыла, как убедительно прозвучало!»; пол/возраст/внешность не описаны.
- **[РЕКОНСТРУКЦИЯ]** взрослый гость 30–50 лет, городская одежда, удивлённое/впечатлённое лицо, сидит у микрофона; для разнообразия — мужчина.

**Промпт Qwen 3.0**

```text
A Russian radio-show guest in his forties, ordinary modern clothes, impressed and slightly amused expression, sitting in a radio studio beside a microphone. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, no text, no watermark, no color.
```

## 1.16 ГОСТЬ 2

**Роль:** второй гость радиостудии. 1 реплика: `p255`.

**Описание**

- **[ТЕКСТ]** «А я, вообще, чуть не побежала звонить в полицию, ха-ха)»; женский род; внешность не описана.
- **[РЕКОНСТРУКЦИЯ]** женщина 25–40 лет, современная городская одежда, оживлённое лицо, сидит у микрофона; может быть чуть испуганно-весёлой.

**Промпт Qwen 3.0**

```text
A Russian female radio-show guest around thirty, modern casual clothes, lively amused expression, sitting in a radio studio beside a microphone. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, no text, no watermark, no color.
```

## 1.17 РАДИОСВЯЗЬ

**Роль:** автоматический/обрывающийся радиоканал в `p152`. 1 реплика.

**Описание**

- **[ТЕКСТ]** «К сожалению радиосвязь была прервана. Надеемся на ваше понимание.»; это не живой персонаж, а голос связи/запись.
- **[РЕКОНСТРУКЦИЯ]** визуально — не лицо, а радиопомехи, телефонный интерфейс или тёмная трубка; для портрета не требуется.

**Промпт Qwen 3.0**

```text
Abstract radio static and a broken phone connection, dark screen with waveform interference, no human figure. Monochrome black-and-white gothic engraving, ink and crosshatching, 16:9, no readable text, no watermark, no color.
```

## 1.18 ОХРАННИК

**Роль:** охранники распорядителя. 5 реплик в 4 сценах: `p337`, `p338`, `p346`, `p371`.

**Описание**

- **[ТЕКСТ]** «один из вооруженных людей»; «один из охранников»; в `p395` две фигуры «рослых мужчин в лыжных масках с автоматами в руках»; в `p337` уводят героя, сажают в фургон, снимают мешок; в `p371` надевают мешок.
- **[РЕКОНСТРУКЦИЯ]** высокий, широкоплечий мужчина 30–45 лет, тёмная тактическая одежда, лыжная маска/балаклава, чёрные перчатки, автомат Калашникова или похожий; тяжёлые ботинки; холодный взгляд через прорези маски. Охранников несколько, выглядят одинаково.

**Промпт Qwen 3.0**

```text
A tall broad-shouldered Russian security guard in his thirties, wearing a black ski mask and dark tactical clothing, black gloves, holding an assault rifle, heavy boots, cold stare through the eye holes. Anonymous and intimidating. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, full-body, dark background, no text, no watermark, no color.
```

## 1.19 РАСПОРЯДИТЕЛЬ

**Роль:** распорядитель игры в русскую рулетку. 22 реплики в 12 сценах: `p332`, `p345`, `p350`, `p351`, `p362`, `p366`, `p372`, `p382`, `p383`, `p388`, `p392`, `p395`.

**Описание**

- **[ТЕКСТ]** в `p395`: «человек», «плотный шарф-маска закрывает его лицо, глаз не видно под дымчатыми стеклами очков», «редко тихий и спокойный голос»; в `p372` — маска, «явно улыбается под маской»; в `p388` «человек поправляет очки на переносице», «даже сквозь маску видно, что распорядитель ухмыляется»; в `p352` «поправляет свои очки»; говорит о правилах игры, деньгах, жизни и смерти.
- **[РЕКОНСТРУКЦИЯ]** мужчина 40–55 лет, худощавый или среднего сложения, элегантный; тёмный длинный пиджак/пальто, тёмные перчатки, плотный шарф-маска на нижней половине лица, дымчатые круглые очки, скрывающие глаза; под маской угадывается спокойная ухмылка; седые волосы могут быть видны; тихая, вкрадчивая пластика.

**Промпт Qwen 3.0**

```text
A mysterious Russian master of ceremonies in his late forties, slender and elegant, wearing a dark long coat, dark gloves, a thick scarf pulled over the lower half of his face, smoky round glasses hiding his eyes, a subtle cruel smile visible under the scarf. Calm, quiet, dangerous. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, waist-up portrait, cellar background, no readable text, no watermark, no color.
```

## 1.20 РЫБАК 1 и РЫБАК 2

**Роль:** двое рыбаков на озере в финале `p373`. По 1 реплике.

**Описание**

- **[ТЕКСТ]** «Двое рыбаков на большом синем озере встречали поздний осенний рассвет»; обсуждают далёкий выстрел, решают, что это местные охотники на зайца. Внешность не описана.
- **[РЕКОНСТРУКЦИЯ]** два русских мужчины 45–65 лет, поздняя осень: тёплые куртки, вязаные шапки, резиновые сапоги, один с седой щетиной/бородой, второй полный и спокойный; сидят в лодке или у костра на берегу, удочки, туман.

**Промпт Qwen 3.0**

```text
Two Russian fishermen in their fifties on a large calm lake at late autumn dawn, warm heavy jackets, knitted hats, rubber boots, one grey-bearded and weathered, the other stocky and calm, sitting in a wooden boat with fishing rods, mist and reeds, pale cold sunrise. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, realistic proportions, wide 16:9, no text, no watermark, no color.
```

---

# 2. Фоновые и упоминаемые персонажи

| Персонаж | Где | Что есть в тексте | Краткая реконструкция |
|---|---|---|---|
| **Полицейские** (двое) | `p56` | Патрульная машина подъезжает к стоянке; двое полицейских с любопытством смотрят из окна; реплик нет | Мужчины 30–45 лет в тёмной форме, скучающие/любопытные; автомобиль с мигалками |
| **Официант** | `p150` | «Официант приносит пиво и закуски»; реплик нет | Мужчина 20–35 лет, белая рубашка/фартук, поднос с пивом и снэками |
| **Отец героя** | упоминается | Умер от рака три месяца назад; был лучшим другом; внешность не описана | Мужчина 55–65 лет, усталое доброе лицо; для воспоминания/фотографии |
| **Начальник героя** | упоминается | Посоветовал обратиться к психотерапевту | Мужчина 45–60 лет, офисный костюм, без деталей |
| **Хромой врач-эрудит** | упоминается | Посмеялся и дал визитку психотерапевта; хромота | Пожилой врач 55–70 лет, трость, старый костюм |
| **Сектанты** | упоминаются | Герой предполагает, что его принесли в жертву сектанты; возможные люди в капюшонах | Безликие фигуры в тёмных балахонах; совпадают с «голосами за дверью» |

Промпты для этих персонажей не обязательны, но если нужны:

```text
Two Russian patrol policemen in their thirties, dark uniforms, sitting in a police car at night, curious tired faces, patrol light glow. Monochrome black-and-white gothic engraving, fine crosshatching, 19th-century book illustration, waist-up, no text, no color.
```

```text
A young Russian waiter in his twenties, white shirt and dark apron, carrying a tray with beer mugs and garlic croutons, old atmospheric bar. Monochrome black-and-white gothic engraving, fine crosshatching, 19th-century book illustration, waist-up, no text, no color.
```

---

# 3. Задники диалогов

## 3.1 Карта сцен

| Задник | Сцены |
|---|---|
| Бар «Анх» — интерьер | `p45`, `p70`, `p91`, `p150`, `p220`, `p264`, `p329` |
| Парковка перед баром | `p36`, `p56`, `p73`, `p138` |
| Задний двор / мусорные контейнеры | `p213` |
| Кабинет психотерапевта | `p47`, `p52`, `p177`, `p287`, `p291` |
| Кабинет психотерапевта — сеанс гипноза / шезлонг | `p318` |
| Внутри гроба / телефон | `p18`, `p19`, `p63`, `p72`, `p131`, `p135`, `p152`, `p155`, `p173`, `p186`, `p188`, `p226`, `p232`, `p255`, `p260`, `p283`, `p326` |
| Старая комната с печью | `p128` |
| Кладбищенский дворик ночью | `p218` |
| Винный погреб / овощехранилище | `p332`, `p338`, `p345`, `p346`, `p350`, `p351`, `p362`, `p366`, `p371`, `p372`, `p382`, `p383`, `p388`, `p392`, `p395` |
| Поле на рассвете / фургон | `p337` |
| Озеро на рассвете / рыбаки | `p373` |

## 3.2 Бар «Анх» — интерьер

**Сцены:** `p45`, `p70`, `p91`, `p150`, `p220`, `p264`, `p329`.

**Описание**

- **[ТЕКСТ]** «старый, атмосферный бар»; играет приятная bossa nova, вроде «Garota de Ipanema»; пахнет пивом и чесночными гренками; друзья поднимают руки; бар «Анх»; по слухам, здесь обосновались чудаки-эзотерики; Хеллоуин; за городом; приносят пиво и закуски.
- **[РЕКОНСТРУКЦИЯ]** старый деревянный бар: тёмные панели, стойка, несколько столиков, стулья, тёплые лампы, винил/радиола, пивные кружки, тарелки с гренками, лёгкий Halloween-декор, египетский символ анха и эзотерические амулеты на стенах (без современного неона). Ночь за окнами, дымка, уютно и немного странно.

**Промпт Qwen 3.0**

```text
Wide interior background of an old atmospheric Russian roadside bar at Halloween night, dark wooden panels, bar counter, small tables and chairs, warm low lamps, vinyl record player, beer mugs and garlic croutons on tables, subtle Egyptian ankh and esoteric amulets on the walls, soft bossa nova mood, empty foreground, no people. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, high contrast, cinematic 16:9, no readable text, no watermark, no color.
```

## 3.3 Парковка перед баром

**Сцены:** `p36`, `p56`, `p73`, `p138`.

**Описание**

- **[ТЕКСТ]** ночная стоянка у бара «Анх»; герой паркуется задом; рядом падает мотоцикл; подходит пьяный байкер; подъезжает полицейская машина; полицейские смотрят из окна; бар за городом, Хеллоуин.
- **[РЕКОНСТРУКЦИЯ]** асфальтовая парковка перед старым придорожным баром; низкое здание с вывеской-эмблемой (без читаемых букв), крыльцо, несколько машин, один упавший мотоцикл, лужи и осенние листья, туман, свет фар, одинокий фонарь. Ночь, поздняя осень.

**Промпт Qwen 3.0**

```text
Wide exterior of a small old roadside bar at night, parking lot in front, dark low building with a generic emblem sign, a few parked cars, one fallen motorcycle on the wet asphalt, autumn leaves and puddles, light fog, a police car pulling into the lot in the distance, Halloween night, cold moonlight, empty foreground. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no readable text, no watermark, no color.
```

## 3.4 Задний двор / мусорные контейнеры

**Сцены:** `p213`.

**Описание**

- **[ТЕКСТ]** «за угол здания», «контейнеры с мусором», «скрывается за зданием»; байкер уводит героя за угол и наносит удар ножом; смерть.
- **[РЕКОНСТРУКЦИЯ]** узкий тёмный хозяйственный проход за баром: кирпичная стена, металлические мусорные контейнеры, мокрый асфальт, одинокая тусклая лампа над дверью, сваленные коробки, глубокие тени; без людей в фокусе.

**Промпт Qwen 3.0**

```text
Wide narrow service alley behind an old bar at night, brick wall, metal dumpsters, wet asphalt, a single dim wall lamp, scattered boxes and trash, deep shadows, ominous and deserted. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no readable text, no watermark, no color.
```

## 3.5 Кабинет психотерапевта

**Сцены:** `p47`, `p52`, `p177`, `p287`, `p291` (и база для `p318`).

**Описание**

- **[ТЕКСТ]** кабинет психотерапевта: мягкие кресла, фотографии кладбищ на столе, запах кофе; специалистка в очках, с блокнотом; спокойная, тихая атмосфера; в `p287` она дарит анх.
- **[РЕКОНСТРУКЦИЯ]** тихий кабинет с двумя мягкими креслами, письменным столом, чашкой кофе, блокнотом и ручкой, папкой с фотографиями кладбищ, стеллажом книг, неяркой настольной лампой; окно с полупрозрачными шторами; прохладные серо-чёрные тона, без мистического свечения.

**Промпт Qwen 3.0**

```text
Wide interior background of a quiet psychotherapist's office, two soft armchairs, wooden desk with a coffee cup, notebook and pen, a folder with photographs of cemeteries and tombstones on the desk, bookshelf, soft table lamp, window with sheer curtains, calm professional atmosphere, empty foreground. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no readable text, no watermark, no color.
```

## 3.6 Кабинет психотерапевта — сеанс гипноза / шезлонг

**Сцены:** `p318`.

**Описание**

- **[ТЕКСТ]** герой приходит в себя «лежа в шезлонге»; перед ним сидит женщина, лица которой он не видит; она что-то записывает в блокнот; рядом папка с фотографиями кладбищ, похорон, склепов, гробов; идёт сеанс гипнотерапии и транскраниальной стимуляции; воспоминания возвращаются.
- **[РЕКОНСТРУКЦИЯ]** тот же кабинет, но затемнённый: шезлонг/кушетка в центре, женщина-психотерапевт в тени с блокнотом, папка с жуткими фотографиями на столе, приглушённая лампа, тёмные шторы; ощущение полусна и контроля. В кадре лица терапевта не видно.

**Промпт Qwen 3.0**

```text
Wide dim psychotherapy office during a hypnosis session, a reclining chair in the foreground, a female therapist sitting in shadow with a notebook, a folder of photographs of cemeteries and coffins open on a table, low lamp light, dark curtains, dreamlike clinical atmosphere, face of the therapist hidden, empty foreground. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no readable text, no watermark, no color.
```

## 3.7 Внутри гроба / телефон

**Сцены:** `p18`, `p19`, `p63`, `p72`, `p131`, `p135`, `p152`, `p155`, `p173`, `p186`, `p188`, `p226`, `p232`, `p255`, `p260`, `p283`, `p326`.

**Описание**

- **[ТЕКСТ]** герой в гробу; вокруг темнота, мало пространства, руки сначала связаны; на ноге рана; телефон светится, звонит, ловит сигнал, разряжается; рядом обивка гроба, клеймо, анх. Все телефонные разговоры происходят из этого положения.
- **[РЕКОНСТРУКЦИЯ]** камера от первого лица внутри тесного деревянного гроба: грубая обивка, царапины, щели, тёмные доски, исцарапанная крышка; холодный свет экрана телефона — единственный источник; вокруг почти чёрная тьма, земля за стенками; клаустрофобия, без полного тела.

**Промпт Qwen 3.0**

```text
First-person view from inside a narrow wooden coffin, rough dark planks and scratched upholstery, cramped claustrophobic space, faint glow of a smartphone screen illuminating the lid, dust and scratches, almost total darkness, earth pressing outside. No visible person, no full body. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no readable text, no watermark, no color.
```

## 3.8 Старая комната с печью

**Сцены:** `p128`.

**Описание**

- **[ТЕКСТ]** герой сидит на холодном полу перед печью и смотрит на затухающий огонь; затем слышит, как кто-то отпирает старую дверь, скрежет ключа, голоса за дверью; «...выбрался! Телефон кто оставил?!»; затем трое людей в чёрных капюшонах врываются (`p234`).
- **[РЕКОНСТРУКЦИЯ]** тёмная старая комната/котельная: массивная чугунная печь, внутри тлеющие угли и зола, холодный бетонный/каменный пол, старые трубы, тяжёлая дверь с большим ключом, одинокая лампа или свет из щели, тени; ощущение заброшенного служебного помещения.

**Промпт Qwen 3.0**

```text
Wide background of an old dark utility room with a large cast-iron stove, dying embers and ash inside, cold stone floor, old pipes, a heavy door with a keyhole and key, faint dim light, shadows in the corners, abandoned and ominous, empty foreground. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no readable text, no watermark, no color.
```

## 3.9 Кладбищенский дворик ночью

**Сцены:** `p218`.

**Описание**

- **[ТЕКСТ]** небольшой кладбищенский дворик; по краю стоит ещё десяток человек; героя ставят на колени; человек в капюшоне с книгой в руках; второй; они снимают капюшоны — это друзья; героя сажают на складное кресло; человек с медицинским чемоданчиком светит фонариком; бывшая девушка подаёт бокал с игристым вином; «молодая луна всходит над кладбищем»; Хеллоуин.
- **[РЕКОНСТРУКЦИЯ]** маленький старый кладбищенский двор ночью: покосившиеся надгробия, кованая ограда, сухие деревья, молодая луна, лёгкий туман; в центре складное кресло, вокруг силуэты гостей, несколько фигур в капюшонах, медицинский чемоданчик, бокал, тёплый луч фонарика; пугающая, но театральная постановка.

**Промпт Qwen 3.0**

```text
Wide night scene of a small old cemetery courtyard, crooked gravestones, wrought-iron fence, bare autumn trees, young crescent moon, light fog, a folding chair in the center, a circle of guests in dark clothes, hooded figures, a medical bag, a glass of sparkling wine, one flashlight beam cutting through darkness, Halloween prank atmosphere. Empty center foreground. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no readable text, no watermark, no color.
```

## 3.10 Винный погреб / овощехранилище распорядителя

**Сцены:** `p332`, `p338`, `p345`, `p346`, `p350`, `p351`, `p362`, `p366`, `p371`, `p372`, `p382`, `p383`, `p388`, `p392`, `p395`.

**Описание**

- **[ТЕКСТ]** старое овощехранилище или винный погреб; груда пустых картонных коробок; тусклый электрический свет; в центре стол; за столом человек в плотном шарфе-маске и дымчатых очках; рядом две фигуры рослых мужчин в лыжных масках с автоматами; стул напротив; тёмные углы, камеры; на столе револьвер и пачки денег.
- **[РЕКОНСТРУКЦИЯ]** подземное/полуподвальное помещение: каменные или кирпичные стены, арочный потолок, деревянные балки, тусклая лампа на проводе, центральный деревянный стол, пара стульев, картонные коробки и ящики вдоль стен, в углах — старые камеры/объективы, на столе хромированный револьвер и пачки купюр; тёмные силуэты охранников у стен; холодно, тихо, опасно.

**Промпт Qwen 3.0**

```text
Wide underground old wine cellar and vegetable storage, stone and brick walls, arched ceiling, wooden beams, single dim hanging bulb, central wooden table with a chrome revolver and stacks of cash, empty cardboard boxes and crates along the walls, old security cameras in dark corners, two tall masked guards with rifles standing in shadow, a chair opposite the table, cold and ominous. Empty foreground. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no readable text, no watermark, no color.
```

## 3.11 Поле на рассвете / фургон

**Сцены:** `p337`.

**Описание**

- **[ТЕКСТ]** героя выводят из фургона в поле с немногочисленными деревьями; на рассвете; один из вооружённых людей показывает в сторону восхода: «Город там. Иди и не оборачивайся!»; через сто метров окрик охранника; вокруг поля, холодный рассвет.
- **[РЕКОНСТРУКЦИЯ]** пустое осеннее поле на рассвете: жухлая трава, редкие деревья, грунтовая дорога, вдали тёмный фургон, несколько вооружённых фигур, низкое бледное солнце у горизонта, туман; одинокая фигура идёт в сторону города; холодно и пусто.

**Промпт Qwen 3.0**

```text
Wide bleak autumn field at cold dawn, withered grass, a few sparse trees, dirt road, a dark van in the distance, a few armed figures standing near it, pale low sun on the horizon, thin mist, a lone small figure walking away toward the sunrise, empty landscape, melancholy and threatening. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no readable text, no watermark, no color.
```

## 3.12 Озеро на рассвете / рыбаки

**Сцены:** `p373`.

**Описание**

- **[ТЕКСТ]** двое рыбаков на большом синем озере встречают поздний осенний рассвет; слышат выстрел; решают, что это местные охотники на зайца; вокруг тихое озеро, холодный рассвет, осень.
- **[РЕКОНСТРУКЦИЯ]** большое спокойное озеро, поздняя осень, рассвет: вода как зеркало, туман над водой, камыши, тёмный лес на берегу, деревянная лодка с двумя рыбаками в тёплой одежде, удочки; вдалеке едва слышен выстрел; грустно и спокойно.

**Промпт Qwen 3.0**

```text
Wide large calm lake at late autumn dawn, mirror-like water, low mist, reeds, dark forest on the far shore, a small wooden boat with two fishermen in warm coats and knitted hats, fishing rods, pale cold sunrise, quiet melancholy, distant shot implied. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no readable text, no watermark, no color.
```

---

# 4. Закадровые задники для телефонных/радио-вставок

В самих сценах телефонных разговоров герой видит только гроб/тьму. Эти фоны имеют смысл, только если вы хотите делать кадры-перебивки «на той стороне провода». Текст их почти не описывает — это чистая реконструкция.

## 4.1 Диспетчерская службы спасения

**Сцены:** `p19`, `p131`, `p135`, `p152`, `p173`, `p188`, `p226`, `p232`, `p260`, `p283`, `p326`.

**Описание:** тёмная диспетчерская, мониторы, гарнитуры, карта города, оператор за стойкой, холодный свет экранов, ночная смена; без читаемых надписей.

```text
Wide modern emergency dispatch center at night, dark room, rows of glowing monitors, a female operator with headset at a console, city map on the wall, cold screen light, tired night shift, no readable text. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no watermark, no color.
```

## 4.2 Центр противодействия терроризму / кабинет капитана

**Сцены:** `p226`, `p232`.

```text
Wide dark counter-terrorism operations room, wall maps, old monitors, desk with phones and folders, a stern captain in uniform seen from behind or in profile, cold night light, no readable text. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no watermark, no color.
```

## 4.3 Радиостудия Cool FM

**Сцены:** `p255`.

**Описание:** тёмная радиостудия, микрофоны, пульт, наушники, стекло, красная лампочка эфира (без букв), гости у микрофонов, Halloween-шоу.

```text
Wide radio studio at night, mixing console, two microphones, headphones, dark acoustic panels, a red on-air lamp without lettering, host and two guests around the table, lively yet slightly sinister Halloween show, no readable text. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no watermark, no color.
```

## 4.4 Похоронный дом «В тиши дубравы»

**Сцены:** `p18`.

```text
Wide dark funeral home office, rows of simple coffins, wreaths and candles in shadow, an old wooden desk with a telephone, pale window light, quiet and cold, no people in the foreground, no readable text. Monochrome black-and-white gothic engraving, 19th-century book illustration, fine crosshatching, cinematic 16:9, no watermark, no color.
```
