export class Card {
    name: string;
    soul: number;
    power: number;
    level: number;
    cost: number;
    color: string;
    imageURL: string;
    text: string;
    trigger: string;
    features: string[];
    title: string;
    flaver: string;
    cardType: string;
    cardNo: string;
    state: string;
    front: boolean;
    marker: Card[];
    constructor(name: string, soul: number, power: number, level: number, cost: number, color: string, imageURL: string, text: string, trigger: string, features: string[], title: string, flaver: string, cardType: string, cardNo: string, state: string, front: boolean, marker: Card[]) 
        {  this.name = name;
            this.soul = soul;
            
            
            this.power = power;
            this.level = level;
            this.cost = cost;
            this.color = color;
            this.imageURL = imageURL;
            this.text = text;
            this.trigger = trigger;
            this.features = features;
            this.title = title;
            this.flaver = flaver;
            this.cardType = cardType;
            this.cardNo = cardNo;
            this.state = state; 
            this.front = front;
            this.marker = marker;

        }
  }