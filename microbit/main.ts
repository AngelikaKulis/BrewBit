// Wpisz ID jako tekst. Na zajęciach użyj wartości z arkusza.
let playerId = "001"
let busy = false
let waiting = false
radio.setGroup(67)
serial.redirectToUSB()
serial.setBaudRate(BaudRate.BaudRate115200)
serial.setRxBufferSize(128)

function menu() {
    basic.showIcon(IconNames.SmallDiamond)
    busy = false
}
function action() {
    if (input.buttonIsPressed(Button.A)) return 0
    if (input.buttonIsPressed(Button.B)) return 1
    if (input.acceleration(Dimension.X) < -450) return 2
    if (input.acceleration(Dimension.X) > 450) return 3
    return -1
}
input.onButtonPressed(Button.A, function () {
    if (busy) return
    busy = true
    let points = 0
    let streak = 0
    basic.showNumber(3)
    basic.pause(400)
    basic.showNumber(2)
    basic.pause(400)
    basic.showNumber(1)
    basic.pause(400)
    for (let i=0; i<12; i++) {
        basic.clearScreen()
        basic.pause(300)
        let task = randint(0,3)
        if (task == 0) basic.showString("A", 1)
        if (task == 1) basic.showString("B", 1)
        if (task == 2) basic.showArrow(ArrowNames.West, 1)
        if (task == 3) basic.showArrow(ArrowNames.East, 1)
        let end = input.runningTime() + 2000 - i * 100
        let ready = false
        let answer = -1
        while (input.runningTime() < end) {
            let a = action()
            if (a == -1) ready = true
            if (ready && a != -1) {
                answer = a
                break
            }
            basic.pause(15)
        }
        if (answer == task) {
            streak++
            points += 10 + Math.min(streak-1, 5)
            basic.showIcon(IconNames.Yes, 200)
        } else {
            streak = 0
            points -= 5
            basic.showIcon(IconNames.No, 200)
        }
    }
    let packet = playerId + "|" + points
    let valid = playerId.length > 0 && packet.length <= 19
    for (let j=0; j<playerId.length; j++) {
        let c = playerId.charCodeAt(j)
        if (c<32 || c>126 || c==124) valid = false
    }
    if (valid) {
        radio.sendString(packet)
        serial.writeLine("S:"+packet)
        basic.showNumber(points, 100)
    } else basic.showString("ID?")
    menu()
})
input.onButtonPressed(Button.B, function () {
    if (busy) return
    busy = true
    waiting = true
    basic.showIcon(IconNames.Diamond, 1)
    serial.writeLine("TOP")
    basic.pause(10000)
    if (waiting) {
        waiting = false
        basic.showString("USB?")
        menu()
    }
})
serial.onDataReceived(serial.delimiters(Delimiters.NewLine), function () {
    let line = serial.readUntil(serial.delimiters(Delimiters.NewLine))
    if (waiting) {
        waiting = false
        basic.showString(line, 75)
        menu()
    }
})
menu()
